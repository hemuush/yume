import type { MonthlySpend } from '@/db/budgetHistory';
import type { Category } from '@/types';
import { everydaySuggestions, monthsBefore, monthTotals, unbudgetedSpend, usualSpend } from './budgetHistory';

const cat = (id: string, parentId: string | null = null): Category =>
  ({ id, name: id, parentId, kind: 'expense', isSensitive: false, isSystem: false }) as Category;
const CATS = [cat('Food'), cat('Cafes', 'Food'), cat('Rent'), cat('Travel'), cat('Pets')];
const row = (categoryId: string, month: string, total: number): MonthlySpend => ({
  categoryId,
  parentId: CATS.find((c) => c.id === categoryId)!.parentId,
  month,
  totalMinor: total * 100,
});
const MONTHS = monthsBefore('2026-01', 3);
const SPEND = [
  ...MONTHS.flatMap((m, i) => [row('Food', m, 5000 + i * 100), row('Cafes', m, 1200), row('Rent', m, 18000)]),
  row('Travel', MONTHS[1], 40000),
  row('Travel', '2026-01', 700),
  row('Cafes', '2026-01', 300),
  row('Pets', '2026-01', -50),
];

it('counts months back across a new year', () => {
  expect(MONTHS).toEqual(['2025-10', '2025-11', '2025-12']);
});

it('adds subcategories to their parent', () => {
  expect(monthTotals(SPEND, 'Food', MONTHS)).toEqual([620000, 630000, 640000]);
  expect(monthTotals(SPEND, 'Cafes', MONTHS)).toEqual([120000, 120000, 120000]);
  expect(monthTotals(SPEND, 'Pets', ['2026-01'])).toEqual([0]);
});

it('gives a usual month only to what is spent on every month', () => {
  const usual = usualSpend(SPEND, CATS, MONTHS);
  expect(usual.get('Food')).toBe(630000);
  expect(usual.has('Travel')).toBe(false);
  expect(everydaySuggestions(CATS, usual).map((c) => c.id)).toEqual(['Food']);
  expect(usualSpend([], CATS, MONTHS).size).toBe(0);
});

it('finds this month’s spending no budget covers', () => {
  expect(unbudgetedSpend(SPEND, CATS, new Set(['Food']), '2026-01')).toEqual({
    totalMinor: 70000,
    names: ['Travel'],
    categoryId: 'Travel',
  });
  expect(unbudgetedSpend(SPEND, CATS, new Set(['Food', 'Travel']), '2026-01')).toBeNull();
});
