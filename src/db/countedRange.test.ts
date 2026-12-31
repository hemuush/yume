/** A period still running counts up to today on every screen; the entries dated later wait for their day. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, getAccountFlow } from '@/db/ledger';
import { createBudget, listBudgetsForMonth } from '@/db/budgets';
import {
  getAccountBreakdown,
  getCategoryOverview,
  getDailyExpenseTotals,
  getPeriodSummary,
  getSubcategoryBreakdown,
} from '@/db/reports';
import { setDefaultCurrency } from '@/db/settings';
import { countedRange } from '@/db/countedRange';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';

const today = toLocalIsoDate(new Date());
const month = { start: today, end: addDaysToIsoDate(today, 10) };

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
});

it('cuts only a period that is still running', () => {
  expect(countedRange(month)).toEqual({ start: today, end: today });
  const past = { start: '2020-01-01', end: '2020-01-31' };
  const ahead = { start: addDaysToIsoDate(today, 1), end: addDaysToIsoDate(today, 30) };
  expect(countedRange(past)).toBe(past);
  expect(countedRange(ahead)).toBe(ahead);
});

it('leaves a later entry out of each total until its day', async () => {
  const bank = (await createAccount({ name: 'Bank', type: 'bank' })).id;
  const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  const entry = { type: 'expense' as const, accountId: bank, categoryId: food };
  await createTransaction({ ...entry, amountMinor: 1_000, date: today });
  await createTransaction({ ...entry, amountMinor: 4_000, date: addDaysToIsoDate(today, 1) });

  expect((await getPeriodSummary(month)).expenseMinor).toBe(1_000);
  expect((await getSubcategoryBreakdown(food, month))[0].totalMinor).toBe(1_000);
  expect((await getAccountBreakdown(month))[0].totalMinor).toBe(1_000);
  expect((await getCategoryOverview(food, 'expense', month)).totalMinor).toBe(1_000);
  expect(await getDailyExpenseTotals(month)).toEqual([{ date: today, totalMinor: 1_000 }]);
  expect((await getAccountFlow(bank, month)).outMinor).toBe(1_000);

  const periodMonth = today.slice(0, 7);
  await createBudget({ categoryId: food, periodMonth, limitAmountMinor: 100_000, rollover: false });
  // The budget's month holds tomorrow too, except on the month's last day.
  const [budget] = await listBudgetsForMonth(periodMonth);
  expect(budget.spentMinor).toBe(1_000);
});
