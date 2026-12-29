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
import { changeNextOccurrence } from '@/db/recurringOccurrence';
import { getAnnualBillGoal, matchGoalToAnnualBill, prepareAnnualBill } from '@/db/annualBills';
import { contributeToGoal, createSavingsGoal } from '@/db/savingsGoals';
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
