/** What each Reports tab's card says, from the figures it is given. */
import type { CashFlowPoint, NetWorthPoint, TrendPoint } from '@/db/reports';
import { cashFlowTop, netWorthTop, overviewTop, spendingTop } from './reportTops';
import { keptSummary } from './reportsInsights';

const NOW = '2026-12';
beforeAll(() => jest.useFakeTimers({ now: new Date(2026, 11, 22, 12) }));
afterAll(() => jest.useRealTimers());
const says = (facts: { label: string; value: string }[] = []) => facts.map((f) => `${f.label}: ${f.value}`);

describe('Overview', () => {
  const month = {
    income: 8624000,
    spent: 4843000,
    due: 640000,
    left: 3141000,
    beforeMinor: 4530000,
    against: '1 Nov to 22 Nov',
    inProgress: true,
    waiting: false,
  };
  it('sets the spending against the same days before, and says where the income stands', () => {
    const top = overviewTop(month);
    expect([top.label, top.figure, top.change, top.line]).toEqual([
      'Spent so far',
      '₹48,430',
      { text: '₹3,130 more', good: false },
      'than 1 Nov to 22 Nov',
    ]);
    expect(says(top.facts)).toEqual(['Income: ₹86,240', 'Bills due: ₹6,400', 'Left of income: ₹31,410']);
    expect(top.parts!.reduce((sum, p) => sum + p.weight, 0)).toBe(month.income);
  });
  it('never shows what is left before the bills are read', () => {
    expect(says(overviewTop({ ...month, due: 0, left: 3781000, waiting: true }).facts)).toEqual([
      'Income: ₹86,240',
      'Left of income: …',
    ]);
  });
  it('says how far a month is over its income, and compares with nothing when there was nothing', () => {
    const over = overviewTop({ ...month, spent: 12043000, left: -4059000, beforeMinor: 0 });
    expect(says(over.facts).at(-1)).toBe('Over income: ₹40,590');
    expect([over.change, over.line]).toEqual([null, null]);
    expect(overviewTop({ ...month, beforeMinor: 4843000 })).toMatchObject({
      change: null,
      line: 'The same as 1 Nov to 22 Nov',
    });
  });
  it('calls a finished period’s leftover kept, and leaves income out when none came in', () => {
    expect(says(overviewTop({ ...month, due: 0, inProgress: false }).facts).at(-1)).toBe('Kept: ₹31,410');
    const none = overviewTop({ ...month, income: 0, due: 0, left: -4843000 });
    expect([none.facts, none.parts]).toEqual([[], []]);
  });
});

describe('History', () => {
  const months = ['2026-09', '2026-10', '2026-11', NOW];
  const labels = ['Sept', 'Oct', 'Nov', 'Dec'];
  const trend = [5420000, 8760000, 5780000, 4843000].map((totalMinor, i) => ({
    label: labels[i],
    month: months[i],
    totalMinor,
  })) as TrendPoint[];
  const spend = {
    trend,
    usualMinor: 6520000,
    estimateMinor: 6359700,
    spentMinor: 4843000,
    running: true,
    periodName: 'December',
    nowMonth: NOW,
  };
  it('reads a running month by where it is heading, never the days so far against whole months', () => {
    const top = spendingTop(spend);
    expect(top).toMatchObject({
      label: 'December is heading for about',
      figure: '₹63,597',
      change: { text: '₹1,603 less', good: true },
      line: 'than your usual ₹65,200',
    });
    // The running month is neither the highest nor the lowest.
    expect(says(top.facts)).toEqual([
      'Spent so far: ₹48,430',
      'Highest · Oct: ₹87,600',
      'Lowest · Sept: ₹54,200',
    ]);
  });
  it('falls back to the usual month, then to what was spent', () => {
    expect(spendingTop({ ...spend, estimateMinor: null })).toMatchObject({
      label: 'Spent in a usual month',
      figure: '₹65,200',
    });
    expect(spendingTop({ ...spend, trend: [], estimateMinor: null, usualMinor: null })).toMatchObject({
      label: 'Spent so far',
      figure: '₹48,430',
      facts: [],
    });
  });
  it('gives cash flow the usual month kept, its best and lowest, and the running month apart', () => {
    const flow = [8500000, 8500000, 8850000, 8624000].map((incomeMinor, i) => ({
      label: labels[i],
      month: months[i],
      incomeMinor,
      expenseMinor: trend[i].totalMinor,
    })) as CashFlowPoint[];
    const top = cashFlowTop(flow, keptSummary(flow, true), NOW, true);
    expect(top.label).toBe('Kept in a usual month');
    expect(top.line).toBe('2 of the last 3 months ended with money left.');
    expect(says(top.facts)).toEqual(['Best · Sept: ₹30,800', 'Lowest · Oct: −₹2,600', 'Dec so far: ₹37,810']);
    expect(cashFlowTop(flow.slice(3), null, NOW, true)).toMatchObject({
      label: 'Kept in Dec so far',
      figure: '₹37,810',
    });
  });
  it('gives net worth its move over the months drawn, and no highest when that is now', () => {
    const worth = [20000000, 22000000, 30250000, 34031100].map((netWorthMinor, i) => ({
      label: labels[i],
      month: months[i],
      netWorthMinor,
    })) as NetWorthPoint[];
    const top = netWorthTop(worth, NOW);
    expect(top).toMatchObject({
      label: 'Net worth now',
      figure: '₹3,40,311',
      change: { text: '₹1,40,311 more', good: true },
      line: 'than at the end of Sept',
    });
    expect(says(top.facts)).toEqual(['End of Sept: ₹2,00,000', 'Since Nov: +₹37,811']);
    expect(netWorthTop([], NOW).figure).toBe('—');
  });
});
