/** A save sets with the phone only the reminders it changed; the first rebuild of a run of the app sets them all. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));

import * as Notifications from 'expo-notifications';
import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory } from '@/db/ledger';
import { createRecurringRule, updateRecurringRule } from '@/db/recurring';
import { updateNotificationPrefs } from '@/db/settings';
import { rebuildNotifications } from './notifications';

const N = Notifications as jest.Mocked<typeof Notifications>;
interface Request {
  identifier: string;
  content: { title: string; body: string; data: Record<string, unknown> };
  trigger: { type: string; date: Date; channelId: string };
}
/** What the phone holds, as expo hands it back: a date trigger comes back with a number. */
const alarms = new Map<string, unknown>();
const setNow: string[] = [];

beforeAll(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 9, 20, 7),
    doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'nextTick'],
  });
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
});
beforeEach(() => {
  N.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
  N.getAllScheduledNotificationsAsync.mockImplementation(async () => [...alarms.values()] as never);
  N.cancelScheduledNotificationAsync.mockImplementation(async (id) => void alarms.delete(id));
  N.scheduleNotificationAsync.mockImplementation((async ({ identifier, content, trigger }: Request) => {
    setNow.push(identifier);
    alarms.set(identifier, {
      identifier,
      content,
      trigger: { type: 'date', value: trigger.date.getTime(), channelId: trigger.channelId },
    });
    return identifier;
  }) as never);
});
afterAll(() => jest.useRealTimers());

it('leaves a reminder alone while the phone holds it word for word, and sets every other', async () => {
  await updateNotificationPrefs({ recurringAlerts: true });
  const bank = await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 100 });
  const bills = await createCategory({ name: 'Bills', kind: 'expense' });
  const input = {
    type: 'expense' as const,
    accountId: bank.id,
    categoryId: bills.id,
    amountMinor: 50000,
    note: 'Rent',
    frequency: 'monthly' as const,
    intervalCount: 1,
    nextRunDate: '2026-11-05',
  };
  const rent = await createRecurringRule(input);
  const rebuild = async () => {
    setNow.length = 0;
    expect(await rebuildNotifications()).toBe(true);
    return [...setNow];
  };
  await rebuild();
  // Rent on 5 November, December and January: said the morning before.
  const rentIds = ['2026-11-04', '2026-12-04', '2027-01-04'].map((day) => `yume-${day}-morning`);
  for (const id of rentIds) expect(alarms.has(id)).toBe(true);
  const all = [...alarms.keys()];

  expect(await rebuild()).toEqual([]);
  expect([...alarms.keys()]).toEqual(all);

  // A new amount changes only the reminders that say it.
  setNow.length = 0;
  await updateRecurringRule(rent.id, { ...input, amountMinor: 60000 });
  await rebuildNotifications();
  expect([...setNow].sort()).toEqual(rentIds);
  for (const id of rentIds) expect(JSON.stringify(alarms.get(id))).toContain('600');

  // One the phone lost, or that no longer reads or rings as planned, is set again.
  alarms.delete(rentIds[0]);
  const second = alarms.get(rentIds[1]) as { content: object };
  alarms.set(rentIds[1], { ...second, content: { ...second.content, body: 'Something else' } });
  const third = alarms.get(rentIds[2]) as { trigger: object };
  alarms.set(rentIds[2], { ...third, trigger: { ...third.trigger, value: 1 } });
  expect((await rebuild()).sort()).toEqual(rentIds);

  // The next day every reminder is set afresh, in case the system dropped an alarm it still lists.
  jest.setSystemTime(new Date(2026, 9, 21, 7));
  expect((await rebuild()).length).toBe(alarms.size);
});

it.each([
  ['Morning', { morningEnabled: true, eveningEnabled: false }, 'morning'],
  ['Evening', { morningEnabled: false, eveningEnabled: true }, 'evening'],
])('reminds of a bill with only the %s time on', async (_name, times, slot) => {
  await updateNotificationPrefs({ recurringAlerts: true, ...times });
  expect(await rebuildNotifications()).toBe(true);
  expect(JSON.stringify(alarms.get(`yume-2026-11-04-${slot}`))).toContain('Rent');
});
