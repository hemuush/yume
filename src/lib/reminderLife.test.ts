/**
 * Months of a phone's life, an hour at a time: a clock, an alarm list that rings, the app opened now and then or not
 * at all, widgets drawing themselves, notifications allowed or not. Checks what rang and what was recorded.
 */
import { createQueuedTestDb } from '@/test-support/realDataTestDb';
import { setTimeZone } from '@/test-support/timeZone';

// One call at a time, as the app's own handle does (db/client.ts): a widget and the app share it.
const mockTestDb = createQueuedTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('./localBackup', () => ({ runLocalBackupIfDue: async () => {} }));
jest.mock('@/widgets/notifyWidgets', () => ({ refreshAllWidgets: async () => {} }));
jest.mock('@/widgets/registry', () => ({ isWidgetName: () => true, renderWidgetByName: async () => null }));

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { createLoan, getLoanSchedule, payInstallment } from '@/db/loans';
import { createRecurringRule } from '@/db/recurring';
import { saveHideSensitiveAmounts } from '@/db/afterCommit';
import { listCardCycles } from '@/db/cardCycles';
import { bumpDataVersion } from '@/db/dataVersion';
import { resetSettingsCache, setAppLockEnabled, updateNotificationPrefs } from '@/db/settings';
import { getNextDueWidgetData } from '@/widgets/data';
import { widgetTaskHandler } from '@/widgets/widgetTaskHandler';
import { toLocalIsoDate, wholeDaysBetween } from './date';
import { rebuildNotifications } from './notifications';
import { runAppMaintenance } from './runAppMaintenance';

const N = Notifications as jest.Mocked<typeof Notifications>;
const STEP = 60 * 60 * 1000;
// Months take a while on a machine busy with the other suites.
jest.setTimeout(120_000);

interface Alarm {
  identifier: string;
  content: { title: string; body: string; data: { url: string; loanId?: string } };
  trigger: { type: string; value: number; channelId: string };
}
interface Rang {
  id: string;
  day: string;
  title: string;
  body: string;
  url: string;
  loanId?: string;
}
const alarms = new Map<string, Alarm>();
let permitted = true;
let rang: Rang[] = [];

function phone() {
  Platform.OS = 'android';
  N.getPermissionsAsync.mockImplementation(async () => ({ granted: permitted, canAskAgain: false }) as never);
  N.getNotificationChannelAsync.mockResolvedValue({ importance: 3 } as never);
  N.setNotificationChannelAsync.mockResolvedValue(null as never);
  N.getAllScheduledNotificationsAsync.mockImplementation(async () => [...alarms.values()] as never);
  N.cancelScheduledNotificationAsync.mockImplementation(async (id) => void alarms.delete(id));
  N.scheduleNotificationAsync.mockImplementation((async (request: never) => {
    const { identifier, content, trigger } = request as {
      identifier: string;
      content: Alarm['content'];
      trigger: { date: Date; channelId: string };
    };
    expect(trigger.date.getTime()).toBeGreaterThan(Date.now());
    alarms.set(identifier, {
      identifier,
      content,
      trigger: { type: 'date', value: trigger.date.getTime(), channelId: trigger.channelId },
    });
    expect(alarms.size).toBeLessThanOrEqual(80);
    return identifier;
  }) as never);
}

/** Lets reminder rebuilds that a save started without waiting for them finish. */
const settle = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await rebuildNotifications();
};

/** The same, without working them out again. */
const letFinish = () => new Promise((r) => setTimeout(r, 0));

const drawWidget = () =>
  widgetTaskHandler({
    widgetInfo: { widgetName: 'Accounts' },
    widgetAction: 'WIDGET_UPDATE',
    renderWidget: () => {},
  } as unknown as Parameters<typeof widgetTaskHandler>[0]);

const openApp = async () => {
  await runAppMaintenance();
  await letFinish();
};

/** Runs the clock to the end of `until`. `each` is called every hour, after what was due then has rung. */
async function live(until: string, each: (now: Date) => Promise<void> | void) {
  while (toLocalIsoDate(new Date()) <= until) {
    const now = new Date();
    for (const a of [...alarms.values()].sort((x, y) => x.trigger.value - y.trigger.value)) {
      if (a.trigger.value > now.getTime()) continue;
      alarms.delete(a.identifier);
      if (permitted)
        rang.push({
          id: a.identifier,
          day: toLocalIsoDate(new Date(a.trigger.value)),
          title: a.content.title,
          body: a.content.body,
          url: a.content.data.url,
          loanId: a.content.data.loanId,
        });
    }
    await each(now);
    jest.setSystemTime(now.getTime() + STEP);
  }
}

const at = (now: Date, hour: number) => now.getHours() === hour;
const said = (pattern: RegExp) => rang.filter((r) => pattern.test(`${r.title}\n${r.body}`));
const daysOf = (pattern: RegExp) => said(pattern).map((r) => r.day);

let bank = '';
let card = '';
let food = '';
let rent = '';
let emi = '';
const rule = (over: Partial<Parameters<typeof createRecurringRule>[0]>) =>
  createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: rent,
    amountMinor: 2500000,
    note: 'Rent',
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-10-05',
    ...over,
  });
const posted = async (note: string) =>
  (
    await mockTestDb.getAllAsync<{ date: string }>(
      'SELECT date FROM transactions WHERE note = ? ORDER BY date',
      [note]
    )
  ).map((r) => r.date);

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 9, 1, 0, 0),
    doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'nextTick'],
  });
  phone();
  permitted = true;
  alarms.clear();
  rang = [];
  const tables = await mockTestDb.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
  );
  await mockTestDb.execAsync('PRAGMA foreign_keys = OFF');
  for (const { name } of tables) await mockTestDb.execAsync(`DROP TABLE ${name}`);
  await mockTestDb.execAsync('PRAGMA foreign_keys = ON');
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  resetSettingsCache();
  bank = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 1e9 })).id;
  card = (
    await createAccount({ name: 'Axis', type: 'credit_card', currency: 'INR', statementDay: 12, dueDay: 2 })
  ).id;
  await mockTestDb.runAsync("UPDATE accounts SET created_at = '2026-10-01 00:00:00'");
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  rent = (await createCategory({ name: 'Housing', kind: 'expense' })).id;
  emi = (await createCategory({ name: 'Loan EMI', kind: 'expense' })).id;
  await updateNotificationPrefs({ recurringAlerts: true, refundAlerts: true });
});
afterAll(() => jest.useRealTimers());

/** The 25,000 rent, a maid to confirm and a loan whose EMI is due on the 15th. */
async function bills() {
  await rule({});
  await rule({ note: 'Maid', postingMode: 'confirm', nextRunDate: '2026-10-08', amountMinor: 300000 });
  return createLoan({
    direction: 'borrowed',
    counterparty: 'HDFC',
    principalMinor: 60000000,
    interestRateAnnualBp: 900,
    tenureMonths: 24,
    startDate: '2026-10-15',
  });
}
const lunch = (date: string) =>
  createTransaction({
    type: 'expense',
    accountId: card,
    categoryId: food,
    amountMinor: 20000,
    date,
    note: 'Lunch',
  });
const RENT = ['2026-10-05', '2026-11-05', '2026-12-05', '2027-01-05', '2027-02-05', '2027-03-05'];
const months = (day: string) =>
  ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02'].map((m) => `${m}-${day}`);

it('opened every day: each payment is announced on its days, and each entry recorded once', async () => {
  const loan = await bills();
  await rule({ note: 'Gym', nextRunDate: '2026-10-31', anchorDay: 31, amountMinor: 150000 });
  await live('2027-02-28', async (now) => {
    const today = toLocalIsoDate(now);
    if (at(now, 8)) await openApp();
    if (at(now, 13) && now.getDate() % 2) await lunch(today);
    if (at(now, 18) && now.getDate() === 4) {
      // Paid two days late.
      const [bill] = await listCardCycles(today);
      if (bill.leftToPayMinor > 0)
        await createTransaction({
          type: 'transfer',
          accountId: bank,
          toAccountId: card,
          amountMinor: bill.leftToPayMinor,
          date: today,
        });
    }
    if (at(now, 19) && now.getDate() === 15) {
      const due = (await getLoanSchedule(loan.id)).filter((p) => p.status !== 'paid' && p.dueDate <= today);
      for (const p of due) await payInstallment(p.id, { accountId: bank, categoryId: emi, paidDate: today });
    }
    if ([13, 18, 19].includes(now.getHours())) await settle();
  });
  expect(new Set(rang.map((r) => r.id)).size).toBe(rang.length);
  expect(await posted('Rent')).toEqual(RENT.slice(0, 5));
  expect(await posted('Gym')).toEqual(['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28']);
  expect(await posted('Maid')).toEqual([]);

  expect(daysOf(/Rent ₹25,000 goes out tomorrow/)).toEqual(months('04'));
  expect(daysOf(/HDFC EMI ₹27,411 is due tomorrow/)).toEqual(months('14'));
  expect(daysOf(/HDFC EMI ₹27,411 is due today/)).toEqual(months('15'));
  expect(said(/EMIs? (is|are) .*late/)).toEqual([]);
  expect(daysOf(/Maid ₹3,000 is due today/)).toEqual(months('08'));
  expect(said(/Maid.* still to be recorded/)).toHaveLength(15); // three days after each
  // Six lunches by 12 October, then the bills of whole months.
  expect(daysOf(/Axis bill ₹[\d,]+ is due in 3 days/)).toEqual([
    '2026-10-30',
    '2026-11-29',
    '2026-12-30',
    '2027-01-30',
    '2027-02-27',
  ]);
  expect(said(/Axis bill ₹1,200 is due/).map((r) => r.day)).toEqual(['2026-10-30', '2026-11-02']);
  expect(daysOf(/Axis bill is 1 day late/)).toEqual(['2026-11-03', '2026-12-03', '2027-01-03', '2027-02-03']);
  expect(said(/Axis bill is [37] days late/)).toEqual([]);
});

it('not opened for five months: payments are still announced for 90 days, then all is recorded once', async () => {
  await bills();
  await openApp();
  await lunch('2026-10-01');
  await settle();
  await live('2027-03-10', () => {});
  expect(daysOf(/EMI ₹27,411 is due tomorrow/)).toEqual(months('14').slice(0, 3));
  expect(daysOf(/is due today/)).toEqual(
    expect.arrayContaining([
      '2026-10-08',
      '2026-10-15',
      '2026-11-02',
      '2026-11-08',
      '2026-12-02',
      '2026-12-15',
    ])
  );
  expect(daysOf(/Open Yume to keep reminders going/)).toEqual(['2026-10-15']);
  expect(await posted('Rent')).toEqual([]);
  await Promise.all([openApp(), drawWidget()]);
  expect(await posted('Rent')).toEqual(RENT);
});

it('not opened for five months, with a widget: entries are recorded on their day and reminders go on', async () => {
  await bills();
  await openApp();
  await lunch('2026-10-01');
  await settle();
  await live('2027-03-10', async (now) => {
    const today = toLocalIsoDate(now);
    if (now.getHours() % 6) return;
    await Promise.all([drawWidget(), drawWidget()]);
    await letFinish();
    expect((await posted('Rent')).at(-1) ?? '').toBe(RENT.filter((d) => d <= today).at(-1) ?? '');
    if (!at(now, 12)) return;
    bumpDataVersion();
    const next = await getNextDueWidgetData();
    expect(wholeDaysBetween(next!.dateIso, today)).toBeLessThanOrEqual(7);
  });
  expect(await posted('Rent')).toEqual(RENT);
  expect(daysOf(/EMI ₹27,411 is due today/)).toEqual(months('15'));
  expect(daysOf(/Maid ₹3,000 is due today/)).toEqual([...months('08'), '2027-03-08']);
  expect(daysOf(/Axis bill is 3 days late/)).toEqual(months('05').slice(1).concat('2027-03-05'));
});

it('says a bill that is due or late today before what only goes out tomorrow', async () => {
  await rule({ note: 'Milk', frequency: 'daily', nextRunDate: '2026-10-02', amountMinor: 6000 });
  await lunch('2026-10-01');
  await live('2026-11-05', async (now) => {
    if (at(now, 8)) await openApp();
  });
  const titles = (day: string) => rang.filter((r) => r.id === `yume-${day}-morning`).map((r) => r.title);
  expect(titles('2026-11-01')).toEqual(['Milk ₹60 goes out tomorrow']);
  expect(titles('2026-11-02')).toEqual(['Axis bill ₹200 is due today']);
  expect(titles('2026-11-03')).toEqual(['Axis bill is 1 day late']);
  expect(said(/Milk/)).toHaveLength(36);
});

it('hides savings with Hide amounts, and every name and amount with app lock', async () => {
  const fund = await createAccount({
    name: 'Nifty',
    type: 'savings',
    currency: 'INR',
    openingBalanceMinor: 0,
    tracked: true,
  });
  await rule({
    type: 'transfer',
    toAccountId: fund.id,
    categoryId: null,
    note: '',
    nextRunDate: '2026-10-09',
  });
  await bills();
  await lunch('2026-10-01');
  await settle();
  const text = () => [...alarms.values()].map((a) => `${a.content.title}\n${a.content.body}`).join('\n');
  expect(text()).toMatch(/SIP · Nifty ₹25,000/);
  await saveHideSensitiveAmounts(true);
  expect(text()).not.toMatch(/Nifty/);
  expect(text()).toMatch(/Rent ₹25,000/);
  await saveHideSensitiveAmounts(false);
  await setAppLockEnabled(true);
  await rebuildNotifications();
  expect(text()).not.toMatch(/Nifty|Rent|Maid|HDFC|Axis|Bank|₹|\d/);
  expect(text()).toMatch(/A loan payment needs a look/);
});

it('sets nothing while notifications are off, and starts again when they are allowed', async () => {
  await rule({});
  permitted = false;
  const daily = async (now: Date) => {
    if (at(now, 8)) await openApp();
  };
  await live('2026-10-20', daily);
  expect(alarms.size).toBe(0);
  expect(await posted('Rent')).toEqual(['2026-10-05']);
  permitted = true;
  await live('2026-11-06', daily);
  expect(daysOf(/Rent/)).toEqual(['2026-11-04']);
  expect(rang[0].day).toBe('2026-10-21');
});

it('goes by the clock of the place the person is in: nothing rings twice or at night after a flight', async () => {
  const back = setTimeZone('Asia/Kolkata');
  try {
    jest.setSystemTime(new Date(2026, 9, 1, 0, 0));
    await bills();
    const daily = async (now: Date) => {
      if (at(now, 8)) await openApp();
    };
    await live('2026-10-12', daily);
    setTimeZone('America/New_York');
    await openApp();
    expect([...alarms.values()].map((a) => new Date(a.trigger.value).getHours())).toEqual(
      expect.arrayContaining([9, 20])
    );
    expect([...alarms.values()].every((a) => [9, 20].includes(new Date(a.trigger.value).getHours()))).toBe(
      true
    );
    await live('2026-11-20', daily); // over the end of summer time there
    expect([...alarms.values()].every((a) => [9, 20].includes(new Date(a.trigger.value).getHours()))).toBe(
      true
    );
    expect(daysOf(/HDFC EMI ₹27,411 is due today/)).toEqual(['2026-10-15', '2026-11-15']);
    expect(await posted('Rent')).toEqual(['2026-10-05', '2026-11-05']);
  } finally {
    back();
  }
});

it('a budget is carried into each month and says once that it is nearly used and once that it is over', async () => {
  await mockTestDb.runAsync(
    "INSERT INTO budgets (id, category_id, period_month, limit_amount_minor, rollover) VALUES ('b', ?, '2026-10', 200000, 0)",
    [food]
  );
  await live('2027-01-31', async (now) => {
    if (at(now, 8)) await openApp();
    if (at(now, 13) && now.getDate() % 2) await lunch(toLocalIsoDate(now));
    if (at(now, 13)) await settle();
  });
  // ₹200 every other day: ₹1,600 on the 15th, ₹2,200 on the 21st, said that evening.
  expect(daysOf(/Food: ₹400 left in your budget/)).toEqual(months('15').slice(0, 4));
  expect(daysOf(/Food is ₹200 over budget/)).toEqual(months('21').slice(0, 4));
  expect(said(/budget/).filter((r) => !/count what/.test(r.body))).toHaveLength(8);
});
