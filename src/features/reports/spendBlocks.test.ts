/** The block's tiles fill it exactly, each big enough to press, and its figures add up to the income. */
import type { CategoryBreakdownItem } from '@/db/reports';
import { spendBlocks, whatChanged } from './spendBlocks';

const cat = (id: string, totalMinor: number): CategoryBreakdownItem => ({
  categoryId: id,
  name: id,
  color: '#8FCBFF',
  totalMinor,
  hasSubcategories: false,
  isSensitive: false,
});
const summary = (incomeMinor: number, rows: CategoryBreakdownItem[], expenseMinor?: number) => ({
  incomeMinor,
  expenseMinor: expenseMinor ?? rows.reduce((sum, c) => sum + c.totalMinor, 0),
  categoryBreakdown: rows,
});
const month = [1800000, 750000, 740000, 620000, 510000, 230000, 150000, 60000].map((v, i) => cat(`c${i}`, v));
const area = (tiles: { w: number; h: number }[]) => tiles.reduce((sum, t) => sum + t.w * t.h, 0);

it.each([
  ['a running month', summary(8500000, month), 640000],
  ['a month with nothing due', summary(8500000, month), 0],
  ['more spent than came in', summary(3000000, month), 640000],
  ['no income', summary(0, month), 0],
  ['income and nothing spent', summary(8500000, []), 0],
  ['almost all of it spent', summary(4861000, month), 0],
])('fills the block with no gaps or overlaps: %s', (_name, current, due) => {
  const { tiles } = spendBlocks(current, due, 380, 392);
  expect(area(tiles)).toBeCloseTo(380 * 392, 0);
  for (const t of tiles) {
    expect(t.x).toBeGreaterThanOrEqual(-0.01);
    expect(t.y).toBeGreaterThanOrEqual(-0.01);
    expect(t.x + t.w).toBeLessThanOrEqual(380.01);
    expect(t.y + t.h).toBeLessThanOrEqual(392.01);
  }
  for (const [i, a] of tiles.entries())
    for (const b of tiles.slice(i + 1))
      expect(
        a.x + a.w <= b.x + 0.01 ||
          b.x + b.w <= a.x + 0.01 ||
          a.y + a.h <= b.y + 0.01 ||
          b.y + b.h <= a.y + 0.01
      ).toBe(true);
});

it('says what is spent, still due and left, which add up to the income', () => {
  const m = spendBlocks(summary(8500000, month), 640000, 380, 392);
  expect([m.income, m.spent, m.due, m.left]).toEqual([8500000, 4860000, 640000, 3000000]);
  expect(m.tiles.reduce((sum, t) => sum + t.amountMinor, 0)).toBe(8500000);
});

it('has nothing left to show once more is spent than came in', () => {
  const { tiles, left } = spendBlocks(summary(3000000, month), 640000, 380, 392);
  expect(left).toBeLessThan(0);
  expect(tiles.map((t) => t.kind)).toContain('due');
  expect(tiles.map((t) => t.kind)).not.toContain('left');
});

it.each([328, 380])('keeps every category big enough to press at %s wide', (width) => {
  const sets = [
    month,
    [60000, 9000, 8000, 7000, 300, 200, 100].map((v, i) => cat(`c${i}`, v * 100)),
    [18000, 12000, 9000, 6000, 400].map((v, i) => cat(`c${i}`, v * 100)),
    [90000, 100].map((v, i) => cat(`c${i}`, v * 100)),
  ];
  for (const rows of sets) {
    const { tiles } = spendBlocks(summary(8500000, rows), 640000, width, 392);
    const sides = tiles.filter((t) => t.kind === 'category').map((t) => Math.min(t.w, t.h));
    expect(Math.min(...sides)).toBeGreaterThanOrEqual(30);
  }
});

it('folds the ones past the eighth into one tile with their total', () => {
  const rows = Array.from({ length: 12 }, (_, i) => cat(`c${i}`, (20 - i) * 10000));
  const { tiles } = spendBlocks(summary(0, rows), 0, 380, 392);
  expect(tiles).toHaveLength(9);
  expect(tiles.find((t) => t.kind === 'rest')).toMatchObject({ name: '4 more', amountMinor: 420000 });
});

it('reports refunds that offset the categories, and spending with no category', () => {
  expect(spendBlocks(summary(0, [cat('a', 100000)], 60000), 0, 380, 392).refunds).toBe(40000);
  const { tiles } = spendBlocks(summary(0, [cat('a', 100000)], 130000), 0, 380, 392);
  expect(tiles.find((t) => t.kind === 'uncategorised')?.amountMinor).toBe(30000);
});

it('draws nothing for an empty period', () => {
  expect(spendBlocks(summary(0, []), 0, 380, 392).tiles).toEqual([]);
});

it('lists the largest moves first and leaves out what stayed the same', () => {
  const moves = whatChanged(
    [cat('rent', 1800000), cat('food', 740000), cat('shop', 620000), cat('new', 5000)],
    [cat('rent', 1800000), cat('food', 754000), cat('shop', 790000)]
  );
  expect(moves.map((m) => [m.category.categoryId, m.diffMinor])).toEqual([
    ['shop', -170000],
    ['food', -14000],
    ['new', 5000],
  ]);
  expect(whatChanged([cat('food', 740000)], [])).toEqual([]);
});

it('gives the bills still due and what is left more room as the text grows', () => {
  const due = (scale: number) =>
    spendBlocks(summary(8500000, month), 64000, 380, 392, scale).tiles.find((t) => t.kind === 'due')!;
  expect(due(1).w).toBe(72);
  expect(due(1.6).w).toBeCloseTo(115.2, 1);
  expect(due(1.6).h).toBeGreaterThanOrEqual(62 * 1.6);
});
