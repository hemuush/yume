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

describe('EMIs', () => {
  const today = toLocalIsoDate(new Date());
  const inDays = (n: number) => addDaysToIsoDate(today, n);
  beforeAll(async () => {
    await mockTestDb.runAsync("UPDATE accounts SET archived = 1 WHERE type = 'credit_card'");
    for (const [id, ...dues] of [
      ['Car', -70, -40, 20],
      ['Home', -3, 27],
    ] as const) {
      await mockTestDb.runAsync(
        "INSERT INTO loans (id, direction, counterparty, principal_minor, interest_rate_annual_bp, tenure_months, start_date, emi_amount_minor, outstanding_principal_minor) VALUES (?, 'borrowed', ?, 10000, 100, 3, '2026-01-01', 5000, 10000)",
        [id, id]
      );
      for (const [n, days] of dues.entries())
        await mockTestDb.runAsync(
          "INSERT INTO loan_payments (id, loan_id, installment_number, due_date, emi_amount_minor, principal_component_minor, interest_component_minor, outstanding_after_minor, status) VALUES (?, ?, ?, ?, 5000, 5000, 0, 0, 'pending')",
          [`${id}${n}`, id, n + 1, inDays(days)]
        );
    }
  });

  it('counts another loan’s late EMI too, in words that fit beside the first', async () => {
    expect(await getNextDueWidgetData()).toMatchObject({
      title: 'Home EMI',
      subtitle: 'Overdue by 3 days · 1 more',
      route: '/loans',
    });
  });

  it('moves to the next one once the late ones are paid, and to nothing when all are', async () => {
    await mockTestDb.runAsync("UPDATE loan_payments SET status = 'paid' WHERE due_date < ?", [today]);
    expect(await getNextDueWidgetData()).toMatchObject({ title: 'Car EMI', subtitle: 'Due in 20 days' });
    await mockTestDb.runAsync("UPDATE loan_payments SET status = 'paid'");
    expect(await getNextDueWidgetData()).toBeNull();
    await mockTestDb.runAsync(
      "UPDATE loan_payments SET status = 'pending', due_date = ? WHERE id IN ('Car0', 'Home0')",
      [inDays(1)]
    );
    expect(await getNextDueWidgetData()).toMatchObject({ dateIso: inDays(1), subtitle: 'Due tomorrow' });
  });
});

it('says money coming in with a plus', async () => {
  await mockTestDb.runAsync('DELETE FROM recurring_rules');
  await mockTestDb.runAsync('DELETE FROM loans');
  const [bank] = (await listAccounts()).filter((a) => a.type === 'bank' && a.currency === 'INR');
  const salary = await createCategory({ name: 'Salary', kind: 'income' });
  await createRecurringRule({
    type: 'income',
    accountId: bank.id,
    categoryId: salary.id,
    amountMinor: 5000000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: addDaysToIsoDate(toLocalIsoDate(new Date()), 3),
  });
  expect(await getNextDueWidgetData()).toMatchObject({ title: 'Salary', sign: '+', amountMinor: 5000000 });
});

it('shows no run past a schedule’s end date', async () => {
  await mockTestDb.runAsync('DELETE FROM recurring_rules');
  const today = toLocalIsoDate(new Date());
  const [bank] = (await listAccounts()).filter((a) => a.type === 'bank' && a.currency === 'INR');
  const [food] = (await listCategories()).filter((c) => c.kind === 'expense');
  const { id } = await createRecurringRule({
    type: 'expense',
    accountId: bank.id,
    categoryId: food.id,
    amountMinor: 1000,
    note: 'Gym',
    frequency: 'weekly',
    intervalCount: 1,
    nextRunDate: addDaysToIsoDate(today, -21),
    postingMode: 'confirm',
  });
  expect((await getNextDueWidgetData())?.dateIso).toBe(today);
  // Its last run was two weeks ago and still waits to be recorded.
  const last = addDaysToIsoDate(today, -14);
  await mockTestDb.runAsync('UPDATE recurring_rules SET end_date = ? WHERE id = ?', [last, id]);
  expect((await getNextDueWidgetData())?.dateIso).toBe(last);

  // Long unanswered, but not over yet: the next one leads.
  await mockTestDb.runAsync(
    'UPDATE recurring_rules SET next_run_date = ?, interval_count = 4, end_date = ? WHERE id = ?',
    [addDaysToIsoDate(today, -40), addDaysToIsoDate(today, 100), id]
  );
  expect((await getNextDueWidgetData())?.dateIso).toBe(addDaysToIsoDate(today, 16));
});
