import { categoryAmounts } from './categoryAmounts';
import { formatMoney } from '@/lib/money';
import type { Category } from '@/types';

const category = (id: string, more: Partial<Category> = {}) =>
  ({ id, name: id, kind: 'expense', parentId: null, isSensitive: false, ...more }) as Category;

const CATEGORIES = [
  category('food'),
  category('swiggy', { parentId: 'food' }),
  category('invest'),
  category('sip', { parentId: 'invest', isSensitive: true }),
  category('rent'),
];
const TOTALS = new Map([
  ['food', 7000],
  ['swiggy', 5000],
  ['sip', 100000],
  ['rent', -400],
]);

it('adds subcategories to their parent and never goes below nothing', () => {
  const amounts = categoryAmounts(CATEGORIES, TOTALS, false);
  expect(amounts.get('food')).toBe(formatMoney(12000));
  expect(amounts.get('swiggy')).toBe(formatMoney(5000));
  expect(amounts.get('invest')).toBe(formatMoney(100000));
  expect(amounts.get('rent')).toBe(formatMoney(0));
});

it('masks the whole of a family with a private member while amounts are hidden', () => {
  const amounts = categoryAmounts(CATEGORIES, TOTALS, true);
  expect(amounts.get('invest')).toContain('••');
  expect(amounts.get('sip')).toContain('••');
  expect(amounts.get('food')).toBe(formatMoney(12000));
});
