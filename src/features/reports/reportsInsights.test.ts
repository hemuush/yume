import {
  baselineFromTrend,
  recurringVsDiscretionary,
  categoryDeltas,
  buildStoryCards,
  patternFacts,
  StoryInput,
  summariseDayTotal,
  budgetCover,
  daySpendFacts,
  keptSummary,
  cashFlowReadLine,
  categoriesAgainstUsual,
} from './reportsInsights';
import type { CategoryBreakdownItem } from '@/db/reports';
import { parseLocalIsoDate } from '@/lib/date';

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

describe('recurringVsDiscretionary', () => {
  it('splits by the fixed-category name set', () => {
    const bd = [cat('a', 'Loan EMI', 2000000), cat('b', 'Rent', 700000), cat('c', 'Food & Dining', 500000)];
    expect(recurringVsDiscretionary(bd)).toEqual({
      recurringMinor: 2700000,
      discretionaryMinor: 500000,
    });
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

// September 2026, over by the time "today" comes.
const SEPTEMBER = { start: '2026-09-01', end: '2026-09-30' };
// One Monday-to-Sunday week.
const WEEK = { start: '2026-09-07', end: '2026-09-13' };

describe('patternFacts: the heaviest day', () => {
  it('returns nothing for a near-empty month', () => {
    expect(patternFacts([{ date: '2026-09-03', totalMinor: 500 }], 30, SEPTEMBER, '2026-10-20')).toEqual([]);
  });
  it('calls out a dominant single day', () => {
    const daily = [
      { date: '2026-09-01', totalMinor: 100000 },
      { date: '2026-09-05', totalMinor: 2000 },
      { date: '2026-09-09', totalMinor: 2000 },
      { date: '2026-09-15', totalMinor: 2000 },
    ];
    // Built with the same toLocaleDateString call as the code: day/month order differs by locale.
    const expectedDate = parseLocalIsoDate('2026-09-01').toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
    });
    const heaviest = patternFacts(daily, 30, SEPTEMBER, '2026-10-20').find((f) => f.key === 'heaviest')!;
    expect(heaviest.kicker).toBe('Heaviest day');
    expect(heaviest.big).toBe(expectedDate);
    expect(heaviest.detail).toMatch(/94% of the month in one day/);
  });
});

describe('patternFacts while the period is still going', () => {
  const daily = (days: number[], amount = 10000) =>
    days.map((d) => ({ date: `2026-09-${String(d).padStart(2, '0')}`, totalMinor: amount }));

  it('says a share is of the month so far, not of the whole month, until the month is over', () => {
    const rows = [
      { date: '2026-09-01', totalMinor: 100000 },
      { date: '2026-09-05', totalMinor: 2000 },
      { date: '2026-09-09', totalMinor: 2000 },
    ];
    const live = patternFacts(rows, 30, SEPTEMBER, '2026-09-12').find((f) => f.key === 'heaviest')!;
    expect(live.detail).toMatch(/96% of the month so far in one day/);
    const over = patternFacts(rows, 30, SEPTEMBER, '2026-10-20').find((f) => f.key === 'heaviest')!;
    expect(over.detail).toMatch(/96% of the month in one day/);
    expect(over.detail).not.toContain('so far');
  });

  it('does not call a month front-loaded before it has had a ninth day to be compared with', () => {
    // Everything so far is in the first eight days, because those are all the days there have been.
    const early = patternFacts(daily([1, 2, 3]), 30, SEPTEMBER, '2026-09-03');
    expect(early.some((f) => f.key === 'frontLoaded')).toBe(false);
    const eighth = patternFacts(daily([1, 2, 3, 4]), 30, SEPTEMBER, '2026-09-08');
    expect(eighth.some((f) => f.key === 'frontLoaded')).toBe(false);
    // Once the ninth day has come and nothing much went out after the first eight, it is.
    const ninth = patternFacts(
      [...daily([1, 2, 3, 4]), { date: '2026-09-09', totalMinor: 1000 }],
      30,
      SEPTEMBER,
      '2026-09-09'
    );
    expect(ninth.some((f) => f.key === 'frontLoaded')).toBe(true);
  });

  it('does not call a trip shorter than eight days front-loaded', () => {
    const trip = { start: '2026-09-01', end: '2026-09-05' };
    expect(patternFacts(daily([1, 2, 3]), 5, trip, '2026-10-20').some((f) => f.key === 'frontLoaded')).toBe(
      false
    );
  });
});

describe('the "what moved" card names the period it is about', () => {
  const base: StoryInput = {
    mover: { categoryId: 'food', name: 'Food', pctChange: 32.4, totalMinor: 2600000 },
    comparisonLabel: 'the month before',
    patterns: [],
    recurringMinor: 0,
    discretionaryMinor: 0,
    spendDays: 10,
    isCurrentPeriod: true,
    unit: 'month',
  };
  const mover = (over: Partial<StoryInput>) =>
    buildStoryCards({ ...base, ...over }).find((c) => c.key === 'mover')!.detail;

  it('says "this month" only for the one in progress, and "that month" (or year) for a past one', () => {
    expect(mover({})).toMatch(/It took .* this month\./);
    expect(mover({ isCurrentPeriod: false })).toMatch(/It took .* that month\./);
    expect(mover({ isCurrentPeriod: false, unit: 'year', comparisonLabel: 'last year' })).toMatch(
      /It took .* that year\./
    );
    expect(mover({ isCurrentPeriod: false, unit: 'period', comparisonLabel: 'the period before' })).toMatch(
      /It took .* in the period\./
    );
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

describe('patternFacts on a custom range or a month in progress', () => {
  // Seven even days spread over the first fortnight (no heavy day, not front-loaded, weekends like
  // weekdays), so only the fallback reads apply.
  const even = ['03', '05', '09', '10', '11', '13', '14'].map((d) => ({
    date: `2026-09-${d}`,
    totalMinor: 10000,
  }));

  it('counts no-spend days only up to today in a month still going, not the days to come', () => {
    const facts = patternFacts(even, 30, { start: '2026-09-01', end: '2026-09-30' }, '2026-09-14');
    // 14 days so far, 7 with spending; the 16 days still to come aren't counted.
    expect(facts.find((f) => f.key === 'noSpend')?.big).toBe('7 no-spend days');
  });

  it('says "the period", and looks at its own first eight days, for a range that is not a whole month', () => {
    const range = { start: '2026-09-20', end: '2026-10-10' };
    const daily = [
      { date: '2026-09-20', totalMinor: 90000 },
      { date: '2026-09-22', totalMinor: 10000 },
      { date: '2026-10-05', totalMinor: 5000 },
    ];
    const facts = patternFacts(daily, 21, range, '2026-10-20');
    expect(facts.find((f) => f.key === 'heaviest')?.detail).toMatch(/of the period in one day/);
    expect(facts.find((f) => f.key === 'frontLoaded')?.detail).toBe(
      'Most of the period went out in its first eight days.'
    );
  });
});

describe('patternFacts', () => {
  it('gives each read a card label, headline and detail', () => {
    // Four quiet weekdays, then a heavy weekend: weekends run well above weekdays.
    const daily = [
      { date: '2026-09-07', totalMinor: 10000 },
      { date: '2026-09-08', totalMinor: 10000 },
      { date: '2026-09-09', totalMinor: 10000 },
      { date: '2026-09-10', totalMinor: 10000 },
      { date: '2026-09-12', totalMinor: 30000 },
      { date: '2026-09-13', totalMinor: 30000 },
    ];
    const facts = patternFacts(daily, 7, WEEK, '2026-10-20');
    const weekend = facts.find((f) => f.key === 'weekends')!;
    // Weekdays average 8,000 over five days (Friday spent nothing); weekends 30,000.
    expect(weekend.big).toBe('Weekends +275%');
    expect(weekend.kicker).toBeTruthy();
    expect(weekend.detail).toBeTruthy();
  });

  it('counts spend-free days in the weekend read', () => {
    // Two weeks (Mon–Sun), spent every weekday and each Saturday, never on a Sunday. Over spend days alone
    // weekends would match weekdays (10,000 each); counting the quiet Sundays they run well below.
    const range = { start: '2026-09-07', end: '2026-09-20' };
    const days = [7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19];
    const daily = days.map((d) => ({ date: `2026-09-${String(d).padStart(2, '0')}`, totalMinor: 10000 }));
    const weekend = patternFacts(daily, 14, range, '2026-10-20').find((f) => f.key === 'weekends')!;
    expect(weekend.big).toBe('Weekends −50%');
  });

  it('leaves out days after today in the weekend read', () => {
    // Today is Friday the 11th: Saturday and Sunday are not here yet, so there is no weekend to compare.
    const daily = ['2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10'].map((date) => ({
      date,
      totalMinor: 10000,
    }));
    expect(patternFacts(daily, 7, WEEK, '2026-09-11').some((f) => f.key === 'weekends')).toBe(false);
  });
});

describe('buildStoryCards', () => {
  const base: StoryInput = {
    mover: null,
    comparisonLabel: 'the month before',
    patterns: [],
    recurringMinor: 0,
    discretionaryMinor: 0,
    spendDays: 21,
    isCurrentPeriod: true,
    unit: 'month',
  };
  const facts = patternFacts(
    [
      { date: '2026-09-07', totalMinor: 10000 },
      { date: '2026-09-08', totalMinor: 10000 },
      { date: '2026-09-09', totalMinor: 10000 },
      { date: '2026-09-10', totalMinor: 10000 },
      { date: '2026-09-12', totalMinor: 30000 },
      { date: '2026-09-13', totalMinor: 30000 },
    ],
    7,
    WEEK,
    '2026-10-20'
  );

  it('tells the period in order: what moved, one rhythm other than the heaviest day, what was spoken for', () => {
    const cards = buildStoryCards({
      ...base,
      mover: { categoryId: 'food', name: 'Food', pctChange: 32.4, totalMinor: 2600000 },
      patterns: facts,
      recurringMinor: 2500000,
      discretionaryMinor: 7500000,
    });
    expect(cards.map((c) => c.key)).toEqual([
      'mover',
      ...facts
        .filter((f) => f.key !== 'heaviest' && f.key !== 'noSpend')
        .slice(0, 1)
        .map((f) => `pattern-${f.key}`),
      'fixed',
    ]);
    // The cards that point somewhere act on the page; the rest are plain.
    expect(cards[0].action).toEqual({ type: 'category', id: 'food' });
    expect(cards.find((c) => c.key === 'fixed')!.action).toEqual({ type: 'categories' });
    // The heaviest day is left to the heatmap and Biggest spends.
    expect(cards.find((c) => c.key === 'pattern-heaviest')).toBeUndefined();
    expect(cards[0].big).toBe('Food +32%');
    const fixed = cards.find((c) => c.key === 'fixed')!;
    expect(fixed.big).toBe('25%');
    expect(fixed.moonFraction).toBeCloseTo(0.25, 3);
  });

  it('leaves out the fixed card when nothing fixed was paid', () => {
    const cards = buildStoryCards({ ...base, discretionaryMinor: 5000 });
    expect(cards.some((c) => c.key === 'fixed')).toBe(false);
  });

  it('opens the leading category on day one and excludes net refunds from the category shares', () => {
    const cards = buildStoryCards({
      ...base,
      spendDays: 1,
      patterns: facts,
      categories: [
        { categoryId: 'ride', name: 'Ride', totalMinor: 1000 },
        { categoryId: 'food', name: 'Food', totalMinor: 3000 },
        { categoryId: 'refund', name: 'Refund', totalMinor: -500 },
      ],
    });
    expect(cards).toHaveLength(1);
    expect(cards[0].action).toEqual({ type: 'category', id: 'food' });
    expect(cards[0].detail).toContain('75%');
  });

  it('offers a breakdown without guessing trends when category totals are unavailable', () => {
    expect(buildStoryCards({ ...base, spendDays: 2 }).map((c) => c.key)).toEqual(['early']);
    // It is a slim note, not a full-height card.
    expect(buildStoryCards({ ...base, spendDays: 2 })[0].compact).toBe(true);
    // A finished period is never "too early".
    expect(
      buildStoryCards({ ...base, spendDays: 2, isCurrentPeriod: false }).map((c) => c.key)
    ).not.toContain('early');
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
