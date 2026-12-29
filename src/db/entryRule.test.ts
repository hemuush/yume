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
  updateRecurringRule,
} from './recurring';
import { updateTransaction } from './transactions';
import { getTransactionById } from './transactionQueries';
import { changeFutureOnes, findFutureChange, findSameSchedule, getEntryRule } from './entryRule';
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

describe('undoing the edit after the future ones were changed too', () => {
  const edit = async (press: number) => {
    const [entry] = await posted();
    const putBack = await askFutureOnes(entry, { ...entry, amountMinor: 64900, accountId: card });
    mockAlert.mock.calls[0][2][press].onPress?.();
    return putBack;
  };

  it('puts the schedule back, once', async () => {
    const before = await rule().catch(() => null);
    const putBack = await edit(1);
    // Pressed at once: it waits for the change to be written first.
    await putBack();
    expect(await rule()).toMatchObject({ amountMinor: 49900, accountId: bank });
    expect((await rule()).frequency).toBe(before!.frequency);
    await putBack();
    expect((await rule()).amountMinor).toBe(49900);
  });

  it('leaves alone what was changed again since, and a schedule never changed', async () => {
    const putBack = await edit(1);
    await new Promise((r) => setTimeout(r, 50));
    await updateRecurringRule(ruleId, { ...(await rule()), amountMinor: 70000 });
    await putBack();
    expect(await rule()).toMatchObject({ amountMinor: 70000, accountId: bank });
    mockAlert.mockClear();
    const [entry] = await posted();
    await (
      await askFutureOnes(entry, { ...entry, amountMinor: 64900 })
    )();
    expect((await rule()).amountMinor).toBe(70000);
  });

  it('says nothing when the schedule was deleted meanwhile', async () => {
    const putBack = await edit(1);
    await new Promise((r) => setTimeout(r, 50));
    await deleteRecurringRule(ruleId);
    await expect(putBack()).resolves.toBeUndefined();
  });

  it('reports a change that could not be saved, and has nothing to put back', async () => {
    const [entry] = await posted();
    const putBack = await askFutureOnes(entry, { ...entry, amountMinor: 64900 });
    await deleteRecurringRule(ruleId);
    mockAlert.mock.calls[0][2][1].onPress();
    await putBack();
    expect(mockAlert.mock.calls.at(-1)![0]).toBe('Couldn’t change the schedule');
  });
});

it('finds a running schedule just like an entry, so a second one is not made', async () => {
  const hand = { type: 'expense', accountId: bank, categoryId: 'subs', amountMinor: 49900 } as Transaction;
  expect((await findSameSchedule({ ...hand, note: ' films' }))?.rule.id).toBe(ruleId);
  for (const other of [
    { note: 'Books' },
    { note: 'Films', amountMinor: 1 },
    { note: 'Films', accountId: card },
  ])
    expect(await findSameSchedule({ ...hand, ...other })).toBeNull();
  await mockDb.runAsync('UPDATE recurring_rules SET active = 0');
  expect(await findSameSchedule({ ...hand, note: 'Films' })).toBeNull();
});

it('says nothing about a schedule that is over', async () => {
  const [entry] = await posted();
  const dearer = { ...entry, amountMinor: 64900 };
  expect(await findFutureChange(entry, dearer)).not.toBeNull();
  await mockDb.runAsync('UPDATE recurring_rules SET end_date = ? WHERE id = ?', [today, ruleId]);
  expect(await findFutureChange(entry, dearer)).toBeNull();
});

it('carries a transfer’s new destination on, and only that', async () => {
  const pot = await createAccount({ name: 'Pot', type: 'savings', currency: 'INR', openingBalanceMinor: 0 });
  const { id } = await createRecurringRule({
    type: 'transfer',
    accountId: bank,
    toAccountId: card,
    amountMinor: 1000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: today,
  });
  ruleId = id;
  const [entry] = await posted();
  const found = await findFutureChange(entry, { ...entry, toAccountId: pot.id });
  expect(found?.change).toEqual({ toAccountId: pot.id });
  await changeFutureOnes(found!);
  expect(await rule()).toMatchObject({ accountId: bank, toAccountId: pot.id, amountMinor: 1000 });
});
