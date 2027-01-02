/** The Categories page's money: a category's own spending net of refunds, or money in, for one month. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, getCategoryTotals } from '@/db/ledger';

it('nets refunds off spending, counts money in, and leaves other months and currencies out', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  const account = async (name: string, currency: string) =>
    (await createAccount({ name, type: 'bank', currency, openingBalanceMinor: 0 })).id;
  const bank = await account('Bank', 'INR');
  const abroad = await account('Abroad', 'USD');
  const food = await createCategory({ name: 'Food', kind: 'expense' });
  const swiggy = await createCategory({ name: 'Swiggy', kind: 'expense', parentId: food.id });
  const rent = await createCategory({ name: 'Rent', kind: 'expense' });
  const pay = await createCategory({ name: 'Pay', kind: 'income' });
  const add = (
    categoryId: string,
    amountMinor: number,
    more: { type?: 'income' | 'expense'; accountId?: string; date?: string; isRefund?: boolean } = {}
  ) =>
    createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId,
      amountMinor,
      date: '2026-11-10',
      ...more,
    });
  await add(food.id, 10000);
  await add(food.id, 3000, { type: 'income', isRefund: true });
  await add(swiggy.id, 5000);
  await add(food.id, 9999, { date: '2026-10-31' });
  await add(food.id, 7777, { accountId: abroad });
  await add(pay.id, 200000, { type: 'income' });

  const totals = await getCategoryTotals({ start: '2026-11-01', end: '2026-11-30' });
  expect(totals.get(food.id)).toBe(7000);
  expect(totals.get(swiggy.id)).toBe(5000);
  expect(totals.get(pay.id)).toBe(200000);
  expect(totals.has(rent.id)).toBe(false);
});
