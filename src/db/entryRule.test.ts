import { createRealDataTestDb } from '@/test-support/realDataTestDb';
let mockDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: jest.fn(async () => true) }));
const mockAlert = jest.fn();
jest.mock('@/components/AppDialog', () => ({ showAlert: (...args: unknown[]) => mockAlert(...args) }));
import { CREATE_TABLES_SQL } from './schema';
import { createAccount } from './accounts';
import {
  createRecurringRule,
  deleteRecurringRule,
  listRecurringRules,
  runDueRecurringRules,
} from './recurring';
import { updateTransaction } from './transactions';
import { getTransactionById } from './transactionQueries';
import { changeFutureOnes, findFutureChange, getEntryRule } from './entryRule';
import { askFutureOnes, futureQuestion } from '@/features/recurring/askFutureOnes';
import { addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';
import type { Transaction } from '@/types';

const today = toLocalIsoDate(new Date());
let bank: string, card: string, ruleId: string;

beforeEach(async () => {
  mockAlert.mockClear();
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  const account = (name: string) =>
    createAccount({ name, type: 'bank', currency: 'INR', openingBalanceMinor: 1000000 });
  bank = (await account('Bank')).id;
  card = (await account('Card')).id;
  await mockDb.runAsync(
    "INSERT INTO categories (id, name, kind) VALUES ('subs', 'Subscriptions', 'expense')"
  );
  ruleId = (
    await createRecurringRule({
      type: 'expense',
      accountId: bank,
      categoryId: 'subs',
      amountMinor: 49900,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: today,
      note: 'Films',
    })
  ).id;
});

async function posted(): Promise<Transaction[]> {
  await runDueRecurringRules();
  const rows = await mockDb.getAllAsync<{ id: string }>(
    'SELECT id FROM transactions WHERE rule_id = ? ORDER BY date',
    [ruleId]
  );
  return Promise.all(rows.map(async (r) => (await getTransactionById(r.id))!));
}
const rule = async () => (await listRecurringRules()).find((r) => r.id === ruleId)!;

it('names the schedule an entry came from, until it is deleted', async () => {
  const [entry] = await posted();
  expect(entry.ruleId).toBe(ruleId);
  expect((await getEntryRule(ruleId))?.name).toBe('Films');
  await deleteRecurringRule(ruleId);
  expect(await getEntryRule(ruleId)).toBeNull();
  expect(await findFutureChange(entry, { ...entry, amountMinor: 64900 })).toBeNull();
});

it('offers a new price and account to the ones to come, and changes nothing else about them', async () => {
  const [entry] = await posted();
  const before = await rule();
  const found = (await findFutureChange(entry, { ...entry, amountMinor: 64900, accountId: card }))!;
  expect(found.change).toEqual({ amountMinor: 64900, accountId: card });
  expect(await rule()).toEqual(before);
  await changeFutureOnes(found);
  expect(await rule()).toEqual({ ...before, amountMinor: 64900, accountId: card });
});

it('does not ask when there is nothing to carry on', async () => {
  const [entry] = await posted();
  expect(await findFutureChange(entry, entry)).toBeNull();
  expect(await findFutureChange({ ...entry, ruleId: null }, { ...entry, amountMinor: 1 })).toBeNull();
  // The schedule already has the new price.
  expect(await findFutureChange({ ...entry, amountMinor: 100 }, { ...entry, amountMinor: 49900 })).toBeNull();
});

it('does not ask about an older month once a later one is recorded', async () => {
  await mockDb.runAsync('UPDATE recurring_rules SET next_run_date = ? WHERE id = ?', [
    addMonthsToIsoDate(today, -1),
    ruleId,
  ]);
  const entries = await posted();
  expect(entries.length).toBeGreaterThan(1);
  expect(await findFutureChange(entries[0], { ...entries[0], amountMinor: 64900 })).toBeNull();
  const last = entries[entries.length - 1];
  expect(await findFutureChange(last, { ...last, amountMinor: 64900 })).not.toBeNull();
});

it('asks after the edit, and leaves the schedule alone unless told to change it', async () => {
  const [entry] = await posted();
  await updateTransaction(entry.id, { ...entry, amountMinor: 64900 });
  await askFutureOnes(entry, { ...entry, amountMinor: 64900 });
  const [title, message, buttons] = mockAlert.mock.calls[0];
  expect(title).toBe('Change future ones too?');
  expect(message).toBe('Films is still scheduled with the old amount.');
  expect((await rule()).amountMinor).toBe(49900);
  buttons[1].onPress();
  await new Promise((r) => setTimeout(r, 50));
  expect((await rule()).amountMinor).toBe(64900);
});

it('says which of the two is old, without a figure', () => {
  expect(futureQuestion({ name: 'Rent', change: { accountId: 'x' } })).toContain('the old account.');
  expect(futureQuestion({ name: 'Rent', change: { accountId: 'x', amountMinor: 5 } })).toContain(
    'old amount and account'
  );
});
