import type { BudgetProgress } from '@/db/budgets';
import { budgetBoard, budgetForecast, giversFor, moneyStep, needMinor, tileRows } from './budgetForecast';

const TODAY = '2026-12-23';
const budget = (
  id: string,
  limit: number,
  spent: number,
  over: Partial<BudgetProgress> = {}
): BudgetProgress => ({
  budget: { id, categoryId: id, periodMonth: '2026-12', limitAmountMinor: limit * 100, rollover: false },
  categoryName: id,
  categoryIcon: 'tag',
  categoryColor: '#FFC24D',
  spentMinor: spent * 100,
  effectiveLimitMinor: limit * 100,
  remainingMinor: (limit - spent) * 100,
  percentUsed: (spent / limit) * 100,
  overBudget: spent > limit,
  ...over,
});

describe('the trend of what is left', () => {
  it('goes from the whole limit down to what is left today, floors each budget at nothing and skips paid bills', () => {
    const { trend, leftMinor, daysInMonth } = budgetBoard(
      [
        budget('Food', 1000, 600, {
          spentByDay: [
            { date: '2026-12-02', amount: 50_000 },
            { date: '2026-12-10', amount: 10_000 },
          ],
        }),
        budget('Fun', 500, 700, { spentByDay: [{ date: '2026-12-05', amount: 70_000 }] }),
        budget('Rent', 9000, 9000, {
          paidOn: '2026-12-01',
          spentByDay: [{ date: '2026-12-01', amount: 900_000 }],
        }),
      ],
      TODAY
    );
    expect(daysInMonth).toBe(31);
    expect(trend).toHaveLength(24);
    expect([trend[0], trend[1], trend[2], trend[5], trend[10]]).toEqual([
      150_000, 150_000, 100_000, 50_000, 40_000,
    ]);
    expect(trend[23]).toBe(leftMinor);
  });

  it('counts an entry dated ahead as spent today, as the totals do', () => {
    const ahead = budget('Food', 1000, 300, { spentByDay: [{ date: '2026-12-30', amount: 30_000 }] });
    const { trend, leftMinor } = budgetBoard([ahead], TODAY);
    expect([trend[22], trend[23]]).toEqual([100_000, leftMinor]);
  });
});

describe('budgetForecast', () => {
  it('says when a budget runs out at this month’s pace, and what a day would get it to the end', () => {
    // 6,900 in 23 days is 300 a day: 1,100 covers three more days.
    const f = budgetForecast(budget('Groceries', 8000, 6900), TODAY);
    expect(f).toMatchObject({ state: 'low', lastsUntil: '2026-12-26', nearlyOut: false, perDayMinor: 13750 });
    expect(f.level).toBeCloseTo(1100 / 8000);
  });

  it('leaves one-off entries out of the pace', () => {
    const headphones = budget('Shopping', 3000, 1800);
    expect(budgetForecast(headphones, TODAY).state).toBe('ok');
    expect(budgetForecast(budget('Trip', 3000, 2700), TODAY).state).toBe('low');
    expect(budgetForecast(budget('Trip', 3000, 2700, { everydaySpentMinor: 0 }), TODAY).state).toBe('ok');
  });

  it('does not warn over a shortfall too small to call, or before the 5th', () => {
    expect(budgetForecast(budget('Transport', 3000, 2300), TODAY).state).toBe('ok');
    expect(budgetForecast(budget('Food', 3000, 2300), '2026-12-04').state).toBe('ok');
  });

  it('keeps a paid bill apart from a budget that is used up', () => {
    expect(budgetForecast(budget('Rent', 18000, 18000, { paidOn: '2026-12-01' }), TODAY).state).toBe('paid');
    expect(budgetForecast(budget('Food', 6000, 6000), TODAY)).toMatchObject({
      state: 'low',
      lastsUntil: null,
    });
  });

  it('says nearly out when less than a day’s spending is left', () => {
    expect(budgetForecast(budget('Food', 7000, 6900), TODAY)).toMatchObject({
      nearlyOut: true,
      lastsUntil: null,
    });
  });

  it('makes no forecast for another month', () => {
    const past = budget('Food', 7000, 6900);
    past.budget.periodMonth = '2026-11';
    expect(budgetForecast(past, TODAY).state).toBe('ok');
  });
});

const MONTH = [
  budget('Food', 6000, 7400),
  budget('Rent', 18000, 18000, { paidOn: '2026-12-01', everydaySpentMinor: 0 }),
  budget('Groceries', 8000, 6900),
  budget('Transport', 3000, 2300),
  budget('Shopping', 5000, 1800),
  budget('Entertainment', 2000, 650),
];

describe('budgetBoard', () => {
  it('adds up what is left without an overspent budget eating into the others', () => {
    const b = budgetBoard(MONTH, TODAY);
    expect(b).toMatchObject({ leftMinor: 635000, overMinor: 140000, overCount: 1, lowCount: 1, daysLeft: 8 });
    expect(b.perDayMinor).toBe(79375);
    expect(b.watch.map((x) => x.progress.categoryName)).toEqual(['Food', 'Groceries']);
    expect(b.ok.map((x) => x.progress.categoryName)).toEqual(['Shopping', 'Transport', 'Entertainment']);
    expect(b.paid.map((x) => x.progress.categoryName)).toEqual(['Rent']);
  });

  it('counts a subcategory inside a budgeted parent once', () => {
    const parent = budget('Food', 6000, 1000);
    const child = budget('Cafes', 1000, 500, { parentCategoryId: 'Food' });
    expect(budgetBoard([parent, child], TODAY)).toMatchObject({ leftMinor: 500000, nestedCount: 1 });
  });
});

describe('covering a budget', () => {
  it('offers the on-track budgets with something to spare, the most first', () => {
    const givers = giversFor(MONTH[0], MONTH, TODAY);
    expect(givers.map((g) => g.progress.categoryName)).toEqual(['Shopping', 'Entertainment']);
    expect(givers[0].maxMinor).toBe(320000);
  });

  it('never lets a budget give its whole limit away', () => {
    const [giver] = giversFor(MONTH[0], [MONTH[0], budget('Gifts', 2000, 0)], TODAY);
    expect(giver.maxMinor).toBe(199900);
  });

  it('leaves nested budgets out, as moving them would change the total', () => {
    const child = budget('Cafes', 1000, 1500, { parentCategoryId: 'Shopping' });
    expect(giversFor(child, [...MONTH, child], TODAY)).toEqual([]);
    expect(giversFor(MONTH[0], [MONTH[0], MONTH[2], child], TODAY)).toEqual([]);
  });

  it('starts from what is needed, in round steps', () => {
    const need = (b: BudgetProgress) => needMinor({ progress: b, forecast: budgetForecast(b, TODAY) });
    expect(need(MONTH[0])).toBe(140000);
    // 9,300 by the end of the month against 8,000.
    expect(need(MONTH[2])).toBe(130000);
    expect([moneyStep(500), moneyStep(140000), moneyStep(6150000)]).toEqual([100, 10000, 100000]);
  });
});

it('fills rows of tiles without leaving one alone', () => {
  const sizes = (n: number, columns: number) =>
    tileRows(Array.from({ length: n }), columns).map((r) => r.length);
  expect([1, 2, 3, 4, 5, 7, 10].map((n) => sizes(n, 3))).toEqual([
    [1],
    [2],
    [3],
    [2, 2],
    [3, 2],
    [3, 2, 2],
    [3, 3, 2, 2],
  ]);
  expect(sizes(3, 2)).toEqual([2, 1]);
  expect(sizes(0, 3)).toEqual([]);
});
