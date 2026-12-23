/** The block's tiles fill it exactly, each with room for its name and figure, and the card's figures add up. */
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

const PHONES = [
  [328, 1],
  [380, 1],
  [380, 1.5],
  [290, 1.6],
] as const;
const sets = {
  'a usual month': month,
  'one that takes most of it': [60000, 9000, 8000, 7000, 300, 200, 100].map((v, i) => cat(`c${i}`, v * 100)),
  'a single category': [cat('a', 85000)],
  'two, one tiny': [90000, 100].map((v, i) => cat(`c${i}`, v * 100)),
  'twelve alike': Array.from({ length: 12 }, (_, i) => cat(`c${i}`, (20 - i) * 10000)),
};

describe.each(PHONES)('at %s wide and text size %s', (width, scale) => {
  it.each(Object.entries(sets))('fills the block with no gaps or overlaps: %s', (_name, rows) => {
    const { tiles, height } = spendBlocks(summary(8500000, rows), 640000, width, scale);
    expect(area(tiles)).toBeCloseTo(width * height, 0);
    for (const t of tiles) {
      expect(t.x).toBeGreaterThanOrEqual(-0.01);
      expect(t.y).toBeGreaterThanOrEqual(-0.01);
      expect(t.x + t.w).toBeLessThanOrEqual(width + 0.01);
      expect(t.y + t.h).toBeLessThanOrEqual(height + 0.01);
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
  it.each(Object.entries(sets))('leaves every tile room for its name and figure: %s', (_name, rows) => {
    const { tiles } = spendBlocks(summary(8500000, rows), 0, width, scale);
    for (const t of tiles) {
      expect(t.w).toBeGreaterThanOrEqual(Math.min(96 * scale, width / 2) - 0.01);
      expect(t.h).toBeGreaterThanOrEqual(59.9 * scale);
    }
  });
});

it('says what is spent, still due and left, which add up to the income, and draws only the spending', () => {
  const m = spendBlocks(summary(8500000, month), 640000, 380);
  expect([m.income, m.spent, m.due, m.left]).toEqual([8500000, 4860000, 640000, 3000000]);
  expect(m.tiles.reduce((sum, t) => sum + t.amountMinor, 0)).toBe(4860000);
  expect(spendBlocks(summary(3000000, month), 640000, 380).left).toBe(-2500000);
});

it('gives a larger category a larger tile', () => {
  const sizes = spendBlocks(summary(0, month.slice(0, 5)), 0, 380).tiles.map((t) => t.w * t.h);
  expect(sizes[0]).toBeGreaterThan(sizes[1]);
  expect(sizes[1]).toBeGreaterThanOrEqual(sizes[4]);
});

it('folds two or more tiny categories into one tile, and leaves a single one its own', () => {
  const tiny = [80000, 15000, 1000, 900].map((v, i) => cat(`c${i}`, v * 100));
  expect(spendBlocks(summary(0, tiny), 0, 380).tiles.at(-1)).toMatchObject({
    name: '2 more',
    amountMinor: 190000,
  });
  expect(spendBlocks(summary(0, tiny.slice(0, 3)), 0, 380).tiles.map((t) => t.kind)).toEqual([
    'category',
    'category',
    'category',
  ]);
});

it('folds the ones past the eighth into one tile with their total', () => {
  const rows = Array.from({ length: 12 }, (_, i) => cat(`c${i}`, (20 - i) * 10000));
  const { tiles } = spendBlocks(summary(0, rows), 0, 380);
  expect(tiles).toHaveLength(9);
  expect(tiles.find((t) => t.kind === 'rest')).toMatchObject({ name: '4 more', amountMinor: 420000 });
});

it('reports refunds that offset the categories, and spending with no category', () => {
  expect(spendBlocks(summary(0, [cat('a', 100000)], 60000), 0, 380).refunds).toBe(40000);
  const { tiles } = spendBlocks(summary(0, [cat('a', 100000)], 130000), 0, 380);
  expect(tiles.find((t) => t.kind === 'uncategorised')?.amountMinor).toBe(30000);
});

it('draws nothing for an empty period', () => {
  expect(spendBlocks(summary(0, []), 0, 380).tiles).toEqual([]);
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
