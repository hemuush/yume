/**
 * A backup made weeks ago holds automatic entries that have come due since: they are recorded as soon as the restore is
 * done, before the reminders and widgets are worked out again.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
const mockOrder: string[] = [];
jest.mock('@/lib/notifications', () => ({
  rebuildNotifications: async () => {
    mockOrder.push('reminders');
    return true;
  },
}));
jest.mock('@/widgets/notifyWidgets', () => ({ refreshAllWidgets: () => mockOrder.push('widgets') }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { countTransactions, createAccount, listAccounts } from '@/db/ledger';
import { createRecurringRule, listRecurringRules } from '@/db/recurring';
import { onTransactionsChanged } from '@/lib/dataEvents';
import { resyncAfterRestore } from '@/lib/restoreSync';

beforeAll(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 29, 12),
    doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'nextTick'],
  });
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
});
afterAll(() => jest.useRealTimers());

it('records what came due since the backup, once, and tells the open screens', async () => {
  const bank = await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 100 });
  const cash = await createAccount({ name: 'Cash', type: 'cash', currency: 'INR', openingBalanceMinor: 0 });
  await createRecurringRule({
    type: 'transfer',
    accountId: bank.id,
    toAccountId: cash.id,
    amountMinor: 5000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-11-10',
  });
  const changed = jest.fn();
  const stop = onTransactionsChanged(() => {
    mockOrder.push('screens');
    changed();
  });
  mockOrder.length = 0;

  await resyncAfterRestore();
  stop();
  expect(await countTransactions()).toBe(2); // 10 Nov and 10 Dec
  expect(changed).toHaveBeenCalledTimes(1);
  expect(mockOrder.indexOf('screens')).toBeLessThan(mockOrder.lastIndexOf('reminders'));
  expect(mockOrder.at(-1)).toBe('widgets');

  await resyncAfterRestore();
  expect(await countTransactions()).toBe(2);
});

it('leaves "Confirm first" entries waiting, and finishes even when one entry cannot be recorded', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  const before = await countTransactions();
  const accounts = await listAccounts();
  const rule = (postingMode: 'automatic' | 'confirm') =>
    createRecurringRule({
      type: 'transfer',
      accountId: accounts[0].id,
      toAccountId: accounts[1].id,
      amountMinor: 100,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-12-20',
      postingMode,
    });
  const waits = await rule('confirm');
  const broken = await rule('automatic');
  await rule('automatic');
  // An older backup can hold a schedule whose account is archived in it.
  await mockTestDb.runAsync('UPDATE recurring_rules SET to_account_id = account_id WHERE id = ?', [
    broken.id,
  ]);
  mockOrder.length = 0;
  await resyncAfterRestore();
  expect(await countTransactions()).toBe(before + 1);
  const rules = await listRecurringRules();
  expect(rules.find((r) => r.id === waits.id)).toMatchObject({ active: true, nextRunDate: '2026-12-20' });
  expect(rules.find((r) => r.id === broken.id)?.active).toBe(false);
  expect(mockOrder.at(-1)).toBe('widgets');
  error.mockRestore();
});

it('still sets the reminders and widgets when the entries cannot be read', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const read = jest.spyOn(mockTestDb, 'getAllAsync').mockRejectedValueOnce(new Error('locked'));
  mockOrder.length = 0;
  await resyncAfterRestore();
  expect(mockOrder).toEqual(['reminders', 'widgets']);
  read.mockRestore();
  warn.mockRestore();
});
