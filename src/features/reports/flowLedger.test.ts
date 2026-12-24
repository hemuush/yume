import { createRealDataTestDb } from '@/test-support/realDataTestDb';
import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { getDailyExpenseTotals, getPeriodSummary } from '@/db/reports';
import { setDefaultCurrency } from '@/db/settings';
import { getMonthlyCashFlow } from '@/db/reportTrends';
import { displayedKept } from './reportsInsights';
import { moneyFlow } from './flowModel';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

it('keeps savings inside the retained amount through deposits, pot-to-pot transfers and withdrawals', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  const account = (name: string, type: 'savings' | 'bank') =>
    createAccount({ name, type, currency: 'INR', openingBalanceMinor: 0 });
  const bank = await account('Checking', 'bank');
  const first = await account('Rainy day', 'savings');
  const second = await account('Travel', 'savings');
  const date = '2024-11-04';
  const range = { start: date, end: date };
  const before = await getPeriodSummary(range);
  for (const type of ['income', 'expense'] as const) {
    const category = await createCategory({ name: type === 'income' ? 'Pay' : 'Rent', kind: type });
    await createTransaction({
      date,
      type,
      accountId: bank.id,
      categoryId: category.id,
      amountMinor: type === 'income' ? 5000000 : 3200000,
    });
  }
  for (const [from, to, amountMinor, contribution] of [
    [bank, first, 1200000, 1200000],
    [first, second, 400000, 1200000],
    [second, bank, 400000, 800000],
    [first, bank, 800000, 0],
  ] as const) {
    await createTransaction({ type: 'transfer', date, accountId: from.id, toAccountId: to.id, amountMinor });
    expect(await getDailyExpenseTotals(range, false, 'signed')).toEqual([{ date, totalMinor: 3200000 }]);
    const summary = await getPeriodSummary(range);
    expect(summary.savingsContributionMinor).toBe(contribution);
    const flow = moneyFlow(summary, before);
    const [month] = await getMonthlyCashFlow(1, new Date(2024, 10, 4));
    expect(month).toMatchObject({ incomeMinor: 5000000, expenseMinor: 3200000 });
    expect(displayedKept(month)).toBe(flow.kept);
    expect(flow.kept).toBe(1800000);
    expect(flow.kept).toBe(summary.netMinor + contribution);
    expect(flow.branches.map((b) => [b.name, b.amount])).toEqual([
      ['Kept', 1800000],
      ['Rent', 3200000],
    ]);
    expect(flow.total).toBe(5000000);
  }
  const refundDate = '2024-11-05';
  const category = await createCategory({ name: 'Returns', kind: 'expense' });
  await createTransaction({
    date: refundDate,
    type: 'income',
    accountId: bank.id,
    categoryId: category.id,
    isRefund: true,
    amountMinor: 120000,
  });
  const extended = { start: date, end: refundDate };
  const signed = await getDailyExpenseTotals(extended, false, 'signed');
  expect(signed.find((d) => d.date === refundDate)?.totalMinor).toBe(-120000);
  const after = await getPeriodSummary(extended);
  expect(after.expenseMinor).toBe(signed.reduce((n, d) => n + d.totalMinor, 0));
  const [month] = await getMonthlyCashFlow(1, new Date(2024, 10, 5));
  expect(displayedKept(month)).toBe(1920000);
  expect(moneyFlow(after, before).kept).toBe(displayedKept(month));
});
