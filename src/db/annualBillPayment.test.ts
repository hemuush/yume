/** A yearly bill's goal follows the bill: paying it releases what was used, and a new amount or date moves the goal. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

let mockDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount } from '@/db/ledger';
import { listGoalActivity } from '@/db/goalHistory';
import {
  createRecurringRule,
  listRecurringRules,
  runDueRecurringRules,
  updateRecurringRule,
} from '@/db/recurring';
import { changeNextOccurrence, undoOccurrenceChange } from '@/db/recurringOccurrence';
import {
  getAnnualBillGoal,
  matchGoalToAnnualBill,
  prepareAnnualBill,
  unlinkAnnualBill,
} from '@/db/annualBills';
import { contributeToGoal, createSavingsGoal } from '@/db/savingsGoals';
import { settleOccurrenceOn } from '@/db/dueRule';
import { resetSettingsCache } from '@/db/settings';

let bank: string;
beforeEach(async () => {
  mockDb = createRealDataTestDb();
  resetSettingsCache();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 10000000 })).id;
  await mockDb.runAsync("INSERT INTO categories (id,name,kind) VALUES ('ins','Insurance','expense')");
});

const bill = (postingMode: 'automatic' | 'confirm' = 'automatic') =>
  createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: 'ins',
    amountMinor: 1200000,
    frequency: 'yearly',
    intervalCount: 1,
    nextRunDate: '2026-11-20',
    note: 'Car insurance',
    postingMode,
  });
const goalOf = async (ruleId: string) => {
  const g = (await getAnnualBillGoal(ruleId))!;
  return [g.reserved_amount_minor, g.target_amount_minor, g.target_date];
};
const prepared = async (postingMode?: 'automatic' | 'confirm', aside = 1200000) => {
  const rule = await bill(postingMode);
  const goalId = await prepareAnnualBill(rule.id, { accountId: bank });
  await contributeToGoal(goalId, aside);
  return { rule, goalId };
};

it('releases the money and starts on next year when the bill posts itself', async () => {
  const { rule, goalId } = await prepared();
  expect(await runDueRecurringRules('2026-11-21')).toBe(1);
  expect(await goalOf(rule.id)).toEqual([0, 1200000, '2027-11-20']);
  expect((await listGoalActivity(goalId))[0]).toMatchObject({
    amount_minor: -1200000,
    balance_after_minor: 0,
  });
});

it('releases only what was paid when it is recorded by hand', async () => {
  const { rule } = await prepared('confirm');
  await changeNextOccurrence(rule.id, '2026-11-20', {
    kind: 'confirm',
    date: '2026-11-20',
    amountMinor: 1000000,
  });
  expect(await goalOf(rule.id)).toEqual([200000, 1200000, '2027-11-20']);
});

it('keeps the money when the bill is skipped', async () => {
  const { rule } = await prepared('confirm');
  await changeNextOccurrence(rule.id, '2026-11-20', { kind: 'skip' });
  expect(await goalOf(rule.id)).toEqual([1200000, 1200000, '2027-11-20']);
});

it('moves the target and the date with the bill, for the next one only or for good', async () => {
  const { rule } = await prepared('confirm');
  await changeNextOccurrence(rule.id, '2026-11-20', {
    kind: 'change',
    date: '2026-12-01',
    amountMinor: 1300000,
  });
  expect(await goalOf(rule.id)).toEqual([1200000, 1300000, '2026-12-01']);
  await changeNextOccurrence(rule.id, '2026-12-01', {
    kind: 'confirm',
    date: '2026-12-01',
    amountMinor: 1300000,
  });
  expect(await goalOf(rule.id)).toEqual([0, 1200000, '2027-11-20']);
  const now = (await listRecurringRules())[0];
  await updateRecurringRule(rule.id, { ...now, amountMinor: 1500000 });
  expect(await goalOf(rule.id)).toEqual([0, 1500000, '2027-11-20']);
});

it('leaves a target the person chose alone until they ask to match it', async () => {
  const rule = await bill();
  const own = await createSavingsGoal({
    name: 'Insurance fund',
    targetAmountMinor: 5000000,
    targetDate: null,
    linkedAccountId: bank,
    reservesAccount: true,
  });
  await prepareAnnualBill(rule.id, { goalId: own.id });
  await updateRecurringRule(rule.id, { ...rule, amountMinor: 1500000 });
  expect(await goalOf(rule.id)).toEqual([0, 5000000, null]);
  await matchGoalToAnnualBill(rule.id);
  expect(await goalOf(rule.id)).toEqual([0, 1500000, '2026-11-20']);
});

it('uses the money for the first of two missed years, and moves the goal past both', async () => {
  const { rule } = await prepared('automatic', 1500000);
  expect(await runDueRecurringRules('2027-12-01')).toBe(2);
  expect(await goalOf(rule.id)).toEqual([0, 1200000, '2028-11-20']);
});

it('releases the money for the last payment but leaves the goal where it was', async () => {
  const { rule } = await prepared();
  await updateRecurringRule(rule.id, { ...rule, endDate: '2027-01-01' });
  expect(await runDueRecurringRules('2026-11-21')).toBe(1);
  expect(await goalOf(rule.id)).toEqual([0, 1200000, '2026-11-20']);
});

it('releases only what was set aside when that is less than the bill, and writes nothing when it is none', async () => {
  const { rule, goalId } = await prepared('automatic', 300000);
  await runDueRecurringRules('2026-11-21');
  expect(await goalOf(rule.id)).toEqual([0, 1200000, '2027-11-20']);
  const lines = (await listGoalActivity(goalId)).length;
  await runDueRecurringRules('2027-11-21');
  expect((await listGoalActivity(goalId)).length).toBe(lines);
});

it('leaves an unlinked goal alone when the bill is paid', async () => {
  const { rule, goalId } = await prepared();
  await unlinkAnnualBill(rule.id);
  await runDueRecurringRules('2026-11-21');
  const goal = await mockDb.getFirstAsync<{ reserved_amount_minor: number; target_date: string }>(
    'SELECT reserved_amount_minor, target_date FROM savings_goals WHERE id = ?',
    [goalId]
  );
  expect(goal).toEqual({ reserved_amount_minor: 1200000, target_date: '2026-11-20' });
});

it('does not take back money put in the goal after the bill was recorded', async () => {
  const { rule, goalId } = await prepared('confirm');
  const undo = await changeNextOccurrence(rule.id, '2026-11-20', {
    kind: 'confirm',
    date: '2026-11-20',
    amountMinor: 1200000,
  });
  await contributeToGoal(goalId, 50000);
  await undoOccurrenceChange(undo);
  expect((await goalOf(rule.id))[0]).toBe(50000);
});

it.each([
  ['with no end', null, '2027-11-20'],
  ['that ends years later', '2030-12-31', '2027-11-20'],
  ['whose last payment it was', '2027-01-01', '2026-11-20'],
])('settled by an entry typed in by hand, on a bill %s, moves the goal on', async (_what, endDate, next) => {
  const { rule } = await prepared('confirm');
  await updateRecurringRule(rule.id, { ...rule, endDate });
  await mockDb.withTransactionAsync((tx) =>
    settleOccurrenceOn(tx as never, { ruleId: rule.id, dueDate: '2026-11-20' }, 1200000)
  );
  expect(await goalOf(rule.id)).toEqual([0, 1200000, next]);
});
