/**
 * The Next Due widget prints amounts in the default currency, so a recurring rule on another currency's account
 * must not be picked, as on Home, Plan and Recurring.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, listAccounts, listCategories } from '@/db/ledger';
import { createRecurringRule } from '@/db/recurring';
import { setDefaultCurrency } from '@/db/settings';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { getNextDueWidgetData } from './data';

it('leaves out a rule on a foreign-currency account and shows the next default-currency rule', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  const inr = await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 });
  const usd = await createAccount({ name: 'Travel', type: 'bank', currency: 'USD', openingBalanceMinor: 0 });
  const food = await createCategory({ name: 'Food', kind: 'expense' });
  const rule = (accountId: string, note: string, amountMinor: number, nextRunDate: string) =>
    createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: food.id,
      amountMinor,
      note,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate,
    });
  await rule(usd.id, 'Dollar plan', 999, '2099-01-05');
  await rule(inr.id, 'Rupee plan', 50000, '2099-01-20');

  const data = await getNextDueWidgetData();
  expect(data?.title).toBe('Rupee plan');
  expect(data?.amountMinor).toBe(50000);
});

it('is not held by one old unanswered entry: shows what is due next and counts what is overdue', async () => {
  await mockTestDb.runAsync('DELETE FROM recurring_rules');
  const [bank] = await listAccounts();
  const [food] = (await listCategories()).filter((c) => c.kind === 'expense');
  const today = toLocalIsoDate(new Date());
  const inDays = (n: number) => addDaysToIsoDate(today, n);
  const rule = (note: string, nextRunDate: string, frequency: 'weekly' | 'yearly') =>
    createRecurringRule({
      type: 'expense',
      accountId: bank.id,
      categoryId: food.id,
      amountMinor: 1000,
      note,
      frequency,
      intervalCount: 1,
      nextRunDate,
      postingMode: 'confirm',
    });
  await rule('Old', inDays(-40), 'yearly');
  const old = await getNextDueWidgetData();
  expect(old?.title).toBe('Old');
  expect(old!.dateIso > today).toBe(true);
  await rule('Rent', inDays(4), 'yearly');
  expect(await getNextDueWidgetData()).toMatchObject({
    title: 'Rent',
    subtitle: 'Due in 4 days · 1 overdue',
  });
  // Late by a few days is still the thing to show, by its latest run and not its first.
  await rule('Maid', inDays(-16), 'weekly');
  expect(await getNextDueWidgetData()).toMatchObject({ title: 'Maid', dateIso: inDays(-2) });
});

it('shows a card bill when that is due first', async () => {
  await mockTestDb.runAsync('DELETE FROM recurring_rules');
  const today = toLocalIsoDate(new Date());
  // The last statement was yesterday, so the card's whole opening debt is on it.
  const statementDay = Number(addDaysToIsoDate(today, -1).slice(8));
  const dueDay = Number(addDaysToIsoDate(today, 5).slice(8));
  await createAccount({
    name: 'Millennia',
    type: 'credit_card',
    currency: 'INR',
    openingBalanceMinor: -1500000,
    statementDay,
    dueDay,
  });
  expect(await getNextDueWidgetData()).toMatchObject({
    title: 'Millennia bill',
    amountMinor: 1500000,
    sign: '-',
    route: '/recurring',
  });
});
