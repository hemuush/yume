import {
  baselineFromTrend,
  categoryDeltas,
  summariseDayTotal,
  budgetCover,
  daySpendFacts,
  keptSummary,
  cashFlowReadLine,
  categoriesAgainstUsual,
} from './reportsInsights';
import type { CategoryBreakdownItem } from '@/db/reports';

const cat = (id: string, name: string, totalMinor: number): CategoryBreakdownItem => ({
  categoryId: id,
  name,
  color: '#000',
  totalMinor,
  hasSubcategories: false,
  isSensitive: false,
});

it('excludes unavailable history from an average but counts recorded zero months', () => {
  expect(
    baselineFromTrend([
      { label: 'Jul', totalMinor: 0, recorded: false },
      { label: 'Aug', totalMinor: 10000, recorded: true },
      { label: 'Sep', totalMinor: 0, recorded: true },
      { label: 'Oct', totalMinor: 20000, recorded: true },
      { label: 'Nov', totalMinor: 0, recorded: false },
    ])
  ).toBe(5000);
  expect(
    baselineFromTrend([
      { label: 'Aug', totalMinor: 0, recorded: false },
      { label: 'Sep', totalMinor: 10000, recorded: true },
      { label: 'Oct', totalMinor: 20000, recorded: true },
    ])
  ).toBeNull();
});

describe('baselineFromTrend', () => {
  it('averages the prior months, excluding the current (last) point', () => {
    const t = [
      { label: 'Apr', totalMinor: 30000 },
      { label: 'May', totalMinor: 40000 },
      { label: 'Jun', totalMinor: 50000 },
      { label: 'Jul', totalMinor: 999999 }, // current — ignored
    ];
    expect(baselineFromTrend(t)).toBe(40000);
  });
  it('is null without at least two prior months', () => {
    expect(
      baselineFromTrend([
        { label: 'Jun', totalMinor: 1 },
        { label: 'Jul', totalMinor: 2 },
      ])
    ).toBeNull();
  });
});

describe('categoryDeltas', () => {
  it('is a percentage vs the same category last period, null when it is new', () => {
    const cur = [cat('a', 'Food', 2000), cat('b', 'Fuel', 1000)];
    const prev = [cat('a', 'Food', 1000)];
    const d = categoryDeltas(cur, prev);
    expect(d.get('a')).toBe(100);
    expect(d.get('b')).toBeNull();
  });
});

describe('summariseDayTotal', () => {
  it('shows total spent when the day has only expenses', () => {
    expect(
      summariseDayTotal([
        { type: 'expense', amountMinor: 12000 },
        { type: 'expense', amountMinor: 8000 },
      ])
    ).toEqual({ label: 'Total spent', amountMinor: 20000, sign: '−' });
  });

  it('shows a positive net when income outweighs spend that day', () => {
    expect(
      summariseDayTotal([
        { type: 'income', amountMinor: 8600000 },
        { type: 'expense', amountMinor: 50000 },
      ])
    ).toEqual({ label: 'Net this day', amountMinor: 8550000, sign: '+' });
  });

  it('shows a negative net when spend outweighs income that day', () => {
    expect(
      summariseDayTotal([
        { type: 'income', amountMinor: 10000 },
        { type: 'expense', amountMinor: 25000 },
      ])
    ).toEqual({ label: 'Net this day', amountMinor: 15000, sign: '−' });
  });

  it('ignores transfers between the user’s own accounts', () => {
    expect(
      summariseDayTotal([
        { type: 'transfer', amountMinor: 500000 },
        { type: 'expense', amountMinor: 3000 },
      ])
    ).toEqual({ label: 'Total spent', amountMinor: 3000, sign: '−' });
  });

  it('handles a day with no countable movement', () => {
    expect(summariseDayTotal([{ type: 'transfer', amountMinor: 500000 }])).toEqual({
      label: 'Total spent',
      amountMinor: 0,
      sign: '',
    });
  });
});

describe('budgetCover', () => {
  const b = (categoryId: string, spentMinor: number, limit: number, parent: string | null = null) => ({
    budget: { categoryId },
    parentCategoryId: parent,
    spentMinor,
    effectiveLimitMinor: limit,
  });
  it('compares only what is spent inside the budgeted categories with their limits', () => {
    expect(budgetCover([b('food', 8000, 12000), b('fuel', 3000, 5000)])).toEqual({
      limitMinor: 17000,
      spentMinor: 11000,
      count: 2,
    });
  });
  it('counts a subcategory budget inside its parent budget once', () => {
    expect(budgetCover([b('food', 8000, 12000), b('snacks', 2000, 3000, 'food')])).toEqual({
      limitMinor: 12000,
      spentMinor: 8000,
      count: 1,
    });
  });
  it('is null with no budgets', () => {
    expect(budgetCover([])).toBeNull();
  });
});

describe('daySpendFacts', () => {
  const sep = { start: '2026-09-01', end: '2026-09-30' };

  it('counts the days so far for the period in progress', () => {
    const f = daySpendFacts(
      [
        { date: '2026-09-02', totalMinor: 30000 },
        { date: '2026-09-04', totalMinor: 10000 },
      ],
      sep,
      '2026-09-10',
      40000
    );
    expect(f).toEqual({ spendDays: 2, countedDays: 10, laterMinor: 0, perDayMinor: 4000 });
  });

  it('keeps entries dated after today out of the spend days and the per-day figure', () => {
    const f = daySpendFacts(
      [
        { date: '2026-09-02', totalMinor: 30000 },
        { date: '2026-09-20', totalMinor: 70000 },
      ],
      sep,
      '2026-09-10',
      100000
    );
    expect(f.spendDays).toBe(1);
    expect(f.laterMinor).toBe(70000);
    expect(f.perDayMinor).toBe(3000);
  });

  it('counts the whole range for a finished period', () => {
    const f = daySpendFacts([{ date: '2026-09-02', totalMinor: 30000 }], sep, '2026-10-03', 30000);
    expect(f).toMatchObject({ spendDays: 1, countedDays: 30, laterMinor: 0, perDayMinor: 1000 });
  });

  it('is all zeros for a range that has not started', () => {
    expect(daySpendFacts([], sep, '2026-08-20', 0)).toEqual({
      spendDays: 0,
      countedDays: 0,
      laterMinor: 0,
      perDayMinor: 0,
    });
  });
});

describe('keptSummary', () => {
  const p = (label: string, incomeMinor: number, expenseMinor: number) => ({
    label,
    incomeMinor,
    expenseMinor,
  });
  const months = [
    p('Jul', 8000000, 5000000),
    p('Aug', 8000000, 9000000),
    p('Sep', 8000000, 4000000),
    p('Oct', 8000000, 1000000),
  ];

  it('averages the finished months, finds the best one and counts those that kept something', () => {
    const s = keptSummary(months, true)!;
    expect(s.months).toBe(3);
    expect(s.avgKeptMinor).toBe(2000000);
    expect(s.best).toEqual({ label: 'Sep', keptMinor: 4000000, ratePct: 50 });
    expect(s.inBlack).toBe(2);
    expect(s.usualRatePct).toBe(25);
  });

  it('counts a last month that is finished', () => {
    expect(keptSummary(months, false)!.months).toBe(4);
  });

  it('is null with fewer than two finished months', () => {
    expect(keptSummary(months.slice(2), true)).toBeNull();
  });

  it('leaves out months with nothing recorded', () => {
    expect(keptSummary([p('May', 0, 0), p('Jun', 0, 0), ...months.slice(0, 2)], false)!.months).toBe(2);
  });
});

describe('cashFlowReadLine', () => {
  const p = (incomeMinor: number, expenseMinor: number) => ({ label: 'Oct', incomeMinor, expenseMinor });

  it('reads a finished month that kept something', () => {
    expect(cashFlowReadLine(p(8000000, 5000000), false, 30)).toMatch(
      /^Oct: .* in, .* out\. Kept .*, 38%\u00A0of\u00A0it\.$/
    );
  });

  it('keeps the share and its last words together, so a wrapped line never strands "of it."', () => {
    const line = cashFlowReadLine(p(8000000, 5000000), false, 30);
    expect(line.endsWith('38%\u00A0of\u00A0it.')).toBe(true);
    expect(line).not.toMatch(/ of it\.$/);
  });

  it('reads a month still going against the usual rate', () => {
    expect(cashFlowReadLine(p(8000000, 5600000), true, 36)).toMatch(
      /^Oct so far: .* in, .* out\. You have kept 30% of it, your usual is 36%\.$/
    );
  });

  it('says when more went out than came in', () => {
    expect(cashFlowReadLine(p(8000000, 9000000), false, null)).toMatch(/more went out than came in\.$/);
  });

  it('says when no income was recorded', () => {
    expect(cashFlowReadLine(p(0, 500000), false, null)).toMatch(/^Oct: no income recorded, .* out\.$/);
  });
});

describe('categoriesAgainstUsual', () => {
  const t = (categoryId: string, name: string, totalsMinor: number[]) => ({
    categoryId,
    name,
    color: '#8FE8C8',
    totalsMinor,
  });

  it('compares the latest month with the earlier ones, furthest over first', () => {
    const rows = categoriesAgainstUsual([
      t('a', 'Dining', [100, 100, 100, 150]),
      t('b', 'Food', [400, 400, 400, 800]),
      t('c', 'Travel', [300, 300, 300, 0]),
    ]);
    expect(rows.map((r) => r.name)).toEqual(['Food', 'Dining', 'Travel']);
    expect(rows[0]).toMatchObject({ usualMinor: 400, nowMinor: 800, pct: 200 });
    expect(rows[2].pct).toBe(0);
  });

  it('counts a category from its first month with spending', () => {
    const rows = categoriesAgainstUsual([t('a', 'Gym', [0, 0, 200, 200, 400])]);
    expect(rows[0].usualMinor).toBe(200);
  });

  it('leaves out a category with fewer than two earlier months', () => {
    expect(categoriesAgainstUsual([t('a', 'New', [0, 0, 0, 200, 400])])).toEqual([]);
    expect(categoriesAgainstUsual([t('a', 'Quiet', [0, 0, 0, 0, 400])])).toEqual([]);
  });
});
