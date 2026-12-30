/** Undoing a paid yearly bill, recorded from Scheduled or typed by hand, puts its goal's money back too. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { getAnnualBillGoal, prepareAnnualBill } from '@/db/annualBills';
import { findDueRule, unsettleOccurrence } from '@/db/dueRule';
import { createRecurringRule } from '@/db/recurring';
import { changeNextOccurrence, undoOccurrenceChange } from '@/db/recurringOccurrence';
import { setDefaultCurrency } from '@/db/settings';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';

const today = toLocalIsoDate(new Date());
let bank: string;
let insurance: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 10_000_000 })).id;
  insurance = (await createCategory({ name: 'Insurance', kind: 'expense' })).id;
});

const rows = async () =>
  JSON.stringify([
    await mockTestDb.getAllAsync('SELECT * FROM savings_goals ORDER BY id'),
    await mockTestDb.getAllAsync('SELECT * FROM goal_activity ORDER BY rowid'),
    await mockTestDb.getAllAsync('SELECT * FROM recurring_rules ORDER BY id'),
  ]);

async function savedUpBill() {
  const due = addDaysToIsoDate(today, 3);
  const rule = await createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: insurance,
    amountMinor: 1_200_000,
    frequency: 'yearly',
    intervalCount: 1,
    nextRunDate: due,
    postingMode: 'confirm',
  });
  await prepareAnnualBill(rule.id, { accountId: bank });
  const goal = (await getAnnualBillGoal(rule.id))!;
  await mockTestDb.runAsync('UPDATE savings_goals SET reserved_amount_minor = 1200000 WHERE id = ?', [
    goal.id,
  ]);
  return { rule, due };
}

it('gives the money back when a Record is undone', async () => {
  const { rule, due } = await savedUpBill();
  const before = await rows();
  const undo = await changeNextOccurrence(rule.id, due, {
    kind: 'confirm',
    date: today,
    amountMinor: 1_200_000,
  });
  expect((await getAnnualBillGoal(rule.id))!.reserved_amount_minor).toBe(0);
  await undoOccurrenceChange(undo);
  expect(await rows()).toBe(before);
});

it('releases it for a bill typed in by hand, and gives it back on undo', async () => {
  const { rule } = await savedUpBill();
  const before = await rows();
  const entry = {
    type: 'expense' as const,
    accountId: bank,
    categoryId: insurance,
    amountMinor: 1_200_000,
    date: today,
  };
  const due = (await findDueRule(entry))!;
  await createTransaction({ ...entry, settles: due });
  expect((await getAnnualBillGoal(due.ruleId))!.reserved_amount_minor).toBe(0);
  await unsettleOccurrence(due);
  expect(await rows()).toBe(before);
  expect(rule.id).toBeTruthy();
});
