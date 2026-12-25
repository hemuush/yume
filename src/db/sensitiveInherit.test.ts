/**
 * "Hide savings & investment amounts" covers a subcategory of a hidden category too: "My SIP" under
 * Investments is hidden with it everywhere, without being flagged on its own.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, listCategories } from '@/db/ledger';
import {
  getAccountBreakdown,
  getCarryInMinor,
  getCategoryMonthlyTotals,
  getDailyExpenseTotals,
  getLargestExpenses,
  getMonthlyCashFlow,
  getMonthPaceInputs,
  getPeriodSummary,
  getReportsMonthInputs,
  getSpendByMonth,
  getStillToPayThisMonth,
  getTodayEverydaySpend,
} from '@/db/reports';
import { createRecurringRule } from '@/db/recurring';
import { createBudget, listBudgetsForMonth } from '@/db/budgets';
import { setDefaultCurrency } from '@/db/settings';
import { privateSummary } from '@/lib/privateSummary';

const month = { start: '2026-09-01', end: '2026-09-30' };
let invest: string;
let sip: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  const bank = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 }))
    .id;
  const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  invest = (await createCategory({ name: 'Investments', kind: 'expense', isSensitive: true })).id;
  sip = (await createCategory({ name: 'My SIP', kind: 'expense', parentId: invest })).id;
  const spend = (categoryId: string, amountMinor: number) =>
    createTransaction({ type: 'expense', accountId: bank, categoryId, amountMinor, date: '2026-09-10' });
  await spend(food, 200000);
  await spend(sip, 1000000);
  await createBudget({ categoryId: sip, limitAmountMinor: 1500000, rollover: false, periodMonth: '2026-09' });
});

describe('a subcategory of a hidden category', () => {
  it('is hidden in the category list, while its own flag stays its own', async () => {
    const mine = (await listCategories()).find((c) => c.id === sip)!;
    expect(mine.isSensitive).toBe(true);
    expect(mine.ownIsSensitive).toBe(false);
  });

  it('leaves the month totals and breakdown with its parent while hiding is on', async () => {
    const summary = await getPeriodSummary(month);
    expect(summary.categoryBreakdown.find((c) => c.categoryId === invest)?.isSensitive).toBe(true);
    const hidden = privateSummary(summary, true);
    expect(hidden.expenseMinor).toBe(200000);
    expect(hidden.categoryBreakdown.map((c) => c.name)).toEqual(['Food']);
  });

  it('leaves daily spending and budgets while hiding is on', async () => {
    expect((await getDailyExpenseTotals(month, true))[0].totalMinor).toBe(200000);
    expect(await listBudgetsForMonth('2026-09', true)).toEqual([]);
    expect(await listBudgetsForMonth('2026-09', false)).toHaveLength(1);
  });
});

describe('a parent with one hidden subcategory', () => {
  const october = { start: '2026-10-01', end: '2026-10-31' };
  const today = '2026-10-20';
  const spent = 50000; // Food, the only spending left once the family is hidden
  let money: string;

  beforeAll(async () => {
    const bank = (
      await createAccount({ name: 'Second bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 })
    ).id;
    const food = (await listCategories()).find((c) => c.name === 'Food')!.id;
    money = (await createCategory({ name: 'Money', kind: 'expense' })).id;
    const gold = (await createCategory({ name: 'Gold', kind: 'expense', parentId: money, isSensitive: true }))
      .id;
    const fees = (await createCategory({ name: 'Bank charges', kind: 'expense', parentId: money })).id;
    const spend = (categoryId: string, amountMinor: number, date: string) =>
      createTransaction({ type: 'expense', accountId: bank, categoryId, amountMinor, date });
    // Gold itself has entries in November only, so October has nothing of the private subcategory.
    await spend(food, spent, '2026-10-05');
    await spend(fees, 700000, '2026-10-05');
    await spend(money, 30000, '2026-10-06');
    await spend(gold, 900000, '2026-11-05');
    await createRecurringRule({
      type: 'expense',
      accountId: bank,
      categoryId: fees,
      amountMinor: 1100,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-10-25',
    });
  });

  it('is private in every period, and still when the subcategory is archived', async () => {
    const row = async () =>
      (await getPeriodSummary(october)).categoryBreakdown.find((c) => c.categoryId === money);
    expect(await row()).toMatchObject({ totalMinor: 730000, isSensitive: true });
    await mockTestDb.runAsync("UPDATE categories SET archived = 1 WHERE name = 'Gold'");
    expect((await row())?.isSensitive).toBe(true);
    await mockTestDb.runAsync("UPDATE categories SET archived = 0 WHERE name = 'Gold'");
  });

  it('leaves the same amount out of every figure as out of the month total', async () => {
    const hidden = privateSummary(await getPeriodSummary(october), true);
    expect(hidden.expenseMinor).toBe(spent);

    const days = await getDailyExpenseTotals(october, true);
    expect(days.map((d) => d.totalMinor)).toEqual([spent]);
    const accounts = await getAccountBreakdown(october, 'expense', true);
    expect(accounts.map((a) => [a.totalMinor, a.topCategories.map((c) => c.name)])).toEqual([
      [spent, ['Food']],
    ]);
    expect((await getAccountBreakdown(october))[0].topCategories.map((c) => c.isSensitive)).toEqual([
      true,
      false,
    ]);
    expect((await getLargestExpenses(october, 5, true)).map((e) => e.amountMinor)).toEqual([spent]);
    expect((await getSpendByMonth(true)).byMonth.get('2026-10')).toBe(spent);
    expect((await getMonthPaceInputs(today, true)).everydaySpentMinor).toBe(spent);
    expect((await getReportsMonthInputs(today, true)).everydaySpentMinor).toBe(spent);
    expect(await getTodayEverydaySpend('2026-10-06', true)).toBe(0);

    const carried = async (hide: boolean) =>
      (await getCarryInMinor('2026-11-01', hide)) - (await getCarryInMinor('2026-10-01', hide));
    expect(await carried(true)).toBe(-spent);
    expect(await carried(false)).toBe(-spent - 730000);

    // The trend reads count up to the real today, so the clock is put at the end of October.
    jest.useFakeTimers({ now: new Date(2026, 9, 31, 12), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      const flow = await getMonthlyCashFlow(1, new Date(), true);
      expect(flow.map((m) => m.expenseMinor)).toEqual([spent]);
      const tracks = await getCategoryMonthlyTotals(1, new Date(), true);
      expect(tracks.map((t) => [t.name, t.totalsMinor])).toEqual([['Food', [spent]]]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('leaves its repeating payments out of what is still to pay', async () => {
    expect(await getStillToPayThisMonth(today)).toBe(1100);
    expect(await getStillToPayThisMonth(today, true)).toBe(0);
  });
});
