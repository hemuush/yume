import { displayedKept } from './reportsInsights';
import { moneyFlow, ribbons } from './flowModel';
import { privateComparison } from '@/lib/privateSummary';

const summary = (
  incomeMinor: number,
  expenseMinor: number,
  amounts: number[] = [],
  savingsContributionMinor = 0
) => ({
  incomeMinor,
  expenseMinor,
  savingsContributionMinor,
  netMinor: incomeMinor - expenseMinor - savingsContributionMinor,
  categoryBreakdown: amounts.map((totalMinor, i) => ({
    categoryId: String(i),
    name: 'Item ' + i,
    totalMinor,
    isSensitive: false,
    hasSubcategories: false,
    color: 'blue',
  })),
  incomeBreakdown: [],
});
const empty = summary(0, 0);
it('shows the same kept amount for savings deposits, withdrawals and transfers', () => {
  const account = summary(5000000, 3200000, [1200000, 640000, 512000, 448000, 400000]);
  for (const savingsContributionMinor of [0, 1800000, -900000, 2100000]) {
    const current = { ...account, savingsContributionMinor, netMinor: 1800000 - savingsContributionMinor };
    const result = moneyFlow(current, empty);
    expect(result.kept).toBe(1800000);
    expect(result.total).toBe(5000000);
    expect(result.branches.filter((b) => b.key === 'kept')).toEqual([
      expect.objectContaining({ amount: 1800000 }),
    ]);
  }
});
it('identifies the largest contributor to a spending change by id', () => {
  const r = moneyFlow(
    summary(5000000, 3200000, [1200000, 640000, 512000, 448000, 400000]),
    summary(5000000, 3600000, [1200000, 760000, 832000, 448000, 360000])
  );
  expect(r.delta).toBe(-400000);
  expect(r.driver).toMatchObject({ id: '2', amount: 512000, prior: 832000 });
});
it('keeps a shortfall separate from income and names the net refund offset', () => {
  expect(moneyFlow(summary(500, 1300, [1700]), empty)).toMatchObject({
    gap: 800,
    refunds: 400,
    total: 1700,
    kept: 0,
  });
});
it('excludes private rows from the diagram and comparison', () => {
  const current = summary(10000, 7000, [5000, 2000]);
  current.categoryBreakdown[0].isSensitive = true;
  const safe = privateComparison(
    { period: 'month', current, previous: current, incomeChangePct: null, expenseChangePct: null },
    true
  );
  const result = moneyFlow(safe.current, safe.previous);
  expect(result.branches.map((b) => b.name)).toEqual(['Kept', 'Item 1']);
  expect(result.spent).toBe(2000);
});
it('balances the displayed amounts and ribbon widths including grouped and fractional amounts', () => {
  for (const current of [
    empty,
    summary(1000, 0),
    summary(0, 900, [900]),
    summary(1300, 1300, [650, 650]),
    summary(5000, 2014, [608, 306, 205, 204, 203, 202, 201, 85]),
    summary(0, 0, [500]),
    summary(100, 900),
  ]) {
    const result = moneyFlow(current, empty);
    const { height, trunk, bands } = ribbons(result.branches, result.total, 50);
    expect(result.branches.reduce((n, b) => n + b.amount, 0)).toBe(result.total);
    expect(bands.reduce((n, b) => n + b.w, 0)).toBeCloseTo(trunk);
    for (const b of bands) {
      expect(b.end).toBeGreaterThanOrEqual(0);
      expect(b.end + b.w).toBeLessThanOrEqual(height);
      expect(b.path).not.toMatch(/NaN|Infinity/);
    }
  }
});

it('uses the same displayed difference for cash flow, kept and shortfall across rounding boundaries', () => {
  for (const [incomeMinor, expenseMinor] of [
    [1051, 249],
    [1049, 251],
    [549, 551],
    [551, 549],
  ]) {
    const model = moneyFlow(summary(incomeMinor, expenseMinor), empty);
    expect(displayedKept({ label: 'Oct', incomeMinor, expenseMinor })).toBe(model.kept - model.gap);
  }
});
