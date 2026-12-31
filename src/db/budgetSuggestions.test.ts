/** What an empty Budgets page offers: last month's dearest categories on a real database. */
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';

let mockDb: AsyncDb;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { listBudgetSuggestions, suggestedLimit } from '@/db/budgetSuggestions';
import { createAccount, createCategory } from '@/db/ledger';
import { resetSettingsCache, setDefaultCurrency } from '@/db/settings';
import { createTransaction } from '@/db/transactions';

it('rounds a limit up from what was spent', () => {
  expect(suggestedLimit(460_000)).toBe(500_000);
  expect(suggestedLimit(210_000)).toBe(250_000);
  expect(suggestedLimit(64_050)).toBe(70_000);
  expect(suggestedLimit(4_500)).toBe(5_000);
});

it('offers last month’s three dearest categories, subcategories counted in and private ones left out', async () => {
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  resetSettingsCache();
  await setDefaultCurrency('INR');
  const bank = (
    await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 5_000_000 })
  ).id;
  const make = async (name: string, parentId?: string, isSensitive = false) =>
    (await createCategory({ name, kind: 'expense', parentId, isSensitive })).id;
  const food = await make('Food');
  const out = await make('Eating out', food);
  const car = await make('Car');
  const fun = await make('Fun');
  const books = await make('Books');
  const secret = await make('Secret', undefined, true);
  const spend = (categoryId: string, amountMinor: number, date: string) =>
    createTransaction({ type: 'expense', accountId: bank, categoryId, amountMinor, date, note: '' });
  await spend(food, 100_000, '2026-02-02');
  await spend(out, 200_000, '2026-02-28');
  await spend(car, 250_000, '2026-02-10');
  await spend(fun, 90_000, '2026-02-11');
  await spend(books, 10_000, '2026-02-12');
  await spend(secret, 900_000, '2026-02-13');
  await spend(books, 900_000, '2026-03-01');

  const shown = await listBudgetSuggestions('2026-03', true);
  expect(shown.map((s) => [s.categoryName, s.spentMinor])).toEqual([
    ['Food', 300_000],
    ['Car', 250_000],
    ['Fun', 90_000],
  ]);
  expect((await listBudgetSuggestions('2026-03'))[0].categoryName).toBe('Secret');
});
