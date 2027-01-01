import { monthAverageMinor, spendSplit } from './spendSplit';
import type { Category, Transaction } from '@/types';

const cat = (id: string, parentId: string | null = null) => ({ id, parentId }) as Category;
const categories = new Map(
  [cat('food'), cat('cafe', 'food'), cat('home'), cat('travel'), cat('fun')].map((c) => [c.id, c])
);
const tx = (categoryId: string | null, amountMinor: number, extra: Partial<Transaction> = {}) =>
  ({ type: 'expense', date: '2026-12-10', categoryId, amountMinor, ...extra }) as Transaction;
const split = (entries: Transaction[]) =>
  spendSplit(entries, categories, '2026-12-06', '2026-12-12', '2026-12-11');

it('names the three biggest, counting a subcategory with its parent, and leaves the rest together', () => {
  const result = split([
    tx('food', 100),
    tx('cafe', 300),
    tx('home', 300),
    tx('travel', 200),
    tx('fun', 50),
    tx(null, 50),
  ])!;
  expect(result.top).toEqual([
    { id: 'food', minor: 400, percent: 40 },
    { id: 'home', minor: 300, percent: 30 },
    { id: 'travel', minor: 200, percent: 20 },
  ]);
  expect(result.restMinor).toBe(100);
});

it('takes a refund off its category and leaves out income, other periods and days to come', () => {
  const result = split([
    tx('food', 500),
    tx('food', 100, { type: 'income', isRefund: true }),
    tx('home', 900, { type: 'income' }),
    tx('home', 900, { date: '2026-12-05' }),
    tx('travel', 900, { date: '2026-12-12' }),
  ])!;
  expect(result.top).toEqual([{ id: 'food', minor: 400, percent: 100 }]);
});

it('is null when nothing was spent', () => {
  expect(split([])).toBeNull();
});

describe('monthAverageMinor', () => {
  it('divides by the days so far this month, by every day of a past one, and shows none for a month to come', () => {
    expect(monthAverageMinor(1900, '2027-01-01', '2027-01-31', '2027-01-19')).toBe(100);
    expect(monthAverageMinor(3100, '2026-12-01', '2026-12-31', '2027-01-19')).toBe(100);
    expect(monthAverageMinor(500, '2027-02-01', '2027-02-28', '2027-01-19')).toBe(0);
  });
});
