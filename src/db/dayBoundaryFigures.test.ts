/** Figures around a change of day, on New Year's Eve: what is dated tomorrow waits for tomorrow, on every screen. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));
jest.mock('@/db/dataVersion', () => ({ getDataVersion: () => 1, isDataVersionTracked: () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, listAccounts } from '@/db/ledger';
import { createLoan, listLoans } from '@/db/loans';
import { listBudgetsForMonth } from '@/db/budgets';
import {
  getCategoryOverview,
  getNetWorthTrend,
  getPeriodSummary,
  getRangeComparison,
  getSpendByMonth,
  trackedBalanceParts,
} from '@/db/reports';
import { clearReadCache } from '@/db/readCache';
import { setDefaultCurrency } from '@/db/settings';

const DECEMBER = { start: '2026-12-01', end: '2026-12-31' };
const NOVEMBER = { start: '2026-11-01', end: '2026-11-30' };
let account: string;
let food: string;

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.setSystemTime(new Date(2026, 11, 30, 23, 59, 40));
  clearReadCache();
  await mockTestDb.execAsync('PRAGMA foreign_keys = OFF');
  for (const table of ['transactions', 'loan_payments', 'loans', 'budgets', 'accounts', 'categories'])
    await mockTestDb.execAsync(`DROP TABLE IF EXISTS ${table}`);
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  account = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 1_000_00 })).id;
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  const spend = (amountMinor: number, date: string) =>
    createTransaction({ type: 'expense', accountId: account, categoryId: food, amountMinor, date });
  await spend(100_00, '2026-12-05');
  await spend(40_00, '2026-12-31');
  clearReadCache();
});
afterEach(() => jest.useRealTimers());

it('counts an entry from its day in the month picker, as the month itself does', async () => {
  expect((await getPeriodSummary(DECEMBER)).expenseMinor).toBe(100_00);
  expect((await getSpendByMonth()).byMonth.get('2026-12')).toBe(100_00);
  jest.setSystemTime(new Date(2026, 11, 31, 9));
  expect((await getSpendByMonth()).byMonth.get('2026-12')).toBe(140_00);
});

it('reads afresh when midnight passes, within the minute a read is shared', async () => {
  await mockTestDb.runAsync(
    "INSERT INTO budgets (id, category_id, period_month, limit_amount_minor) VALUES ('b', ?, '2026-12', 50000)",
    [food]
  );
  expect((await getRangeComparison(DECEMBER, NOVEMBER)).current.expenseMinor).toBe(100_00);
  expect((await listBudgetsForMonth('2026-12'))[0].spentMinor).toBe(100_00);
  jest.setSystemTime(new Date(2026, 11, 31, 0, 0, 1));
  expect((await getRangeComparison(DECEMBER, NOVEMBER)).current.expenseMinor).toBe(140_00);
  expect((await listBudgetsForMonth('2026-12'))[0].spentMinor).toBe(140_00);
});

it('leaves a loan that starts next year out of the tracked balance until its money arrives', async () => {
  const income = (await createCategory({ name: 'Loan money', kind: 'income' })).id;
  await createLoan({
    direction: 'borrowed',
    counterparty: 'Bank loan',
    principalMinor: 12_000_00,
    interestRateAnnualBp: 0,
    tenureMonths: 12,
    startDate: '2027-01-05',
    emiStartDate: '2027-02-05',
    disbursement: { accountId: account, categoryId: income },
  });
  const tracked = async () => {
    clearReadCache();
    const parts = trackedBalanceParts({
      accounts: await listAccounts(),
      loans: await listLoans(),
      people: [],
      defaultCurrency: 'INR',
    });
    return parts.accountsMinor + parts.loansMinor;
  };
  // Neither the money nor the debt is here yet: 1,000 opening less the 100 spent.
  expect(await tracked()).toBe(900_00);
  expect((await getNetWorthTrend(1))[0].netWorthMinor).toBe(900_00);
  jest.setSystemTime(new Date(2027, 0, 5, 9));
  expect(await tracked()).toBe(860_00);
  expect((await getNetWorthTrend(1))[0].netWorthMinor).toBe(860_00);
});

it('ends the net worth line at today while the month runs, though Reports asks for its last day', async () => {
  const lastDay = new Date(2026, 11, 31);
  // 1,000 opening less the 100 spent; tomorrow's 40 has not gone out.
  expect((await listAccounts())[0].currentBalanceMinor).toBe(900_00);
  expect((await getNetWorthTrend(7, lastDay)).at(-1)).toMatchObject({ label: 'Now', netWorthMinor: 900_00 });
  // A year in progress: December's point, then January's, which holds what was dated later in December.
  const across = await getNetWorthTrend(2, new Date(2027, 0, 31));
  expect(across.map((p) => p.netWorthMinor)).toEqual([900_00, 860_00]);
  jest.setSystemTime(new Date(2026, 11, 31, 9));
  expect((await getNetWorthTrend(7, lastDay)).at(-1)?.netWorthMinor).toBe(860_00);
});

it('ends a running month’s category bar today, as the category total does', async () => {
  const overview = await getCategoryOverview(food, 'expense', DECEMBER);
  expect(overview.totalMinor).toBe(100_00);
  expect(overview.months.at(-1)).toEqual({ month: '2026-12', totalMinor: 100_00 });
});
