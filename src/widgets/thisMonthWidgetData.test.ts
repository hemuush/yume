/**
 * The This Month widget follows Home's month card: while "hide savings & investment amounts" is on, nothing
 * about savings reaches the widget (no Saved figure or segment).
 */
import type React from 'react';
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { setDefaultCurrency, setHideSensitiveAmounts } from '@/db/settings';
import { formatMoney } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';
import { getThisMonthWidgetData, getSuuWidgetData } from './data';
import { ThisMonthWidget } from './ThisMonthWidget';
import { heroSlices } from '@/features/home/heroSlices';
import { createRecurringRule } from '@/db/recurring';

// Tests that name a month use ones far ahead, so their entries never land in the real months used further down.
it('refreshes widget totals after a write when the clock moved backwards', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setHideSensitiveAmounts(false);
  const bank = await createAccount({ name: 'Clock test', type: 'bank', openingBalanceMinor: 0 });
  const food = await createCategory({ name: 'Clock test food', kind: 'expense' });
  const month = new Date(2091, 0, 15);
  const startedAt = Date.now() + 10_000;
  const clock = jest.spyOn(Date, 'now').mockReturnValue(startedAt);
  try {
    expect((await getThisMonthWidgetData(month)).spentMinor).toBe(0);
    await createTransaction({
      type: 'expense',
      accountId: bank.id,
      categoryId: food.id,
      amountMinor: 10000,
      date: '2091-01-10',
    });
    clock.mockReturnValue(startedAt - 60_000);
    expect((await getThisMonthWidgetData(month)).spentMinor).toBe(10000);
  } finally {
    clock.mockRestore();
  }
});

it('excludes sensitive spending and future repeating bills from hidden widget projections', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  const now = new Date(2090, 0, 15);
  const bank = await createAccount({
    name: 'Privacy test',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 0,
  });
  const sensitive = await createCategory({ name: 'Private investments', kind: 'expense', isSensitive: true });
  await createTransaction({
    type: 'expense',
    accountId: bank.id,
    categoryId: sensitive.id,
    amountMinor: 999900,
    date: '2090-01-10',
  });
  await createRecurringRule({
    type: 'expense',
    accountId: bank.id,
    categoryId: sensitive.id,
    amountMinor: 123400,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2090-01-20',
  });
  await setHideSensitiveAmounts(true);
  const hidden = await getThisMonthWidgetData(now);
  expect(hidden.spentMinor).toBe(0);
  expect(hidden.slices.due ?? 0).toBe(0);
  expect(hidden.dueMinor).toBe(0);
  expect(hidden.pace?.projectedMinor ?? 0).toBe(0);
  await setHideSensitiveAmounts(false);
  const visible = await getThisMonthWidgetData(now);
  expect(visible.spentMinor).toBe(999900);
  expect(visible.dueMinor).toBe(123400);
  expect(visible.freeMinor).toBeLessThan(hidden.freeMinor);
  expect(visible.pace?.projectedMinor ?? 0).toBeGreaterThan(0);
});

it('takes unpaid bills off what is left, and draws last month’s leftover with this month’s money', async () => {
  const now = new Date(2094, 1, 10);
  await mockTestDb.execAsync('DELETE FROM transactions; DELETE FROM recurring_rules;');
  const bank = await createAccount({ name: 'Bills test', type: 'bank', openingBalanceMinor: 0 });
  const rent = await createCategory({ name: 'Bills test rent', kind: 'expense' });
  const pay = await createCategory({ name: 'Bills test pay', kind: 'income' });
  const add = (type: 'income' | 'expense', categoryId: string, amountMinor: number, date: string) =>
    createTransaction({ type, accountId: bank.id, categoryId, amountMinor, date });
  await add('income', pay.id, 400000, '2094-01-05');
  await add('income', pay.id, 600000, '2094-02-01');
  await add('expense', rent.id, 250000, '2094-02-02');
  await createRecurringRule({
    type: 'expense',
    accountId: bank.id,
    categoryId: rent.id,
    amountMinor: 300000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2094-02-20',
  });
  const data = await getThisMonthWidgetData(now);
  expect(data.dueMinor).toBe(300000);
  expect(data.freeMinor).toBe(400000 + 600000 - 250000 - 300000);
  expect(data.slices.spent).toBeCloseTo(0.25);
  expect(data.hasSetAside).toBe(false);

  // A SIP still to come this month is not free either.
  const fund = await createAccount({ name: 'Bills test fund', type: 'savings', openingBalanceMinor: 0 });
  await createRecurringRule({
    type: 'transfer',
    accountId: bank.id,
    toAccountId: fund.id,
    amountMinor: 150000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2094-02-25',
  });
  const later = Date.now() + 5000;
  const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
  const withSip = await getThisMonthWidgetData(now);
  clock.mockRestore();
  expect(withSip).toMatchObject({ hasSetAside: true, dueMinor: 300000, freeMinor: 450000 - 150000 });
});

function texts(node: unknown): string[] {
  if (node == null || node === false) return [];
  if (Array.isArray(node)) return node.flatMap(texts);
  const el = node as React.ReactElement<{ text?: string; label?: string; children?: unknown }>;
  if (typeof el.type !== 'function') return [];
  const out: string[] = [];
  if (typeof el.props.text === 'string') out.push(el.props.text);
  if (typeof el.props.label === 'string') out.push(el.props.label);
  const fn = el.type as ((props: unknown) => unknown) & { __name__?: string };
  return [...out, ...texts(el.props.children), ...(fn.__name__ ? [] : texts(fn(el.props)))];
}

it.each([
  { dueMinor: 0, label: 'Left to spend', amountMinor: 50000 },
  { dueMinor: 20000, label: 'Left after bills', amountMinor: 30000 },
  { dueMinor: 80000, label: 'Short for bills', amountMinor: 30000 },
])('uses the signed balance after a savings withdrawal ($label)', ({ dueMinor, label, amountMinor }) => {
  const incomeMinor = 100000;
  const spentMinor = 150000;
  const savedMinor = -100000;
  const shown = texts(
    ThisMonthWidget({
      monthLabel: 'November',
      daysLeft: 3,
      spentMinor,
      savedMinor,
      hideSavings: false,
      freeMinor: incomeMinor - spentMinor - savedMinor - dueMinor,
      dueMinor,
      slices: heroSlices(incomeMinor, spentMinor, savedMinor, dueMinor),
      pace: null,
      primary: '#A6B4F2',
    })
  );
  expect(shown).toContain(label);
  expect(shown).toContain(formatMoney(amountMinor));
  expect(shown).not.toContain('Overspent by');
});

describe('the This Month widget with savings hidden', () => {
  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
    await setDefaultCurrency('INR');
    const bank = await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 });
    const pot = await createAccount({
      name: 'Pot',
      type: 'savings',
      currency: 'INR',
      openingBalanceMinor: 0,
    });
    const salary = (await createCategory({ name: 'Salary', kind: 'income' })).id;
    const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
    const date = toLocalIsoDate(new Date());
    const lastMonth = toLocalIsoDate(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
    // Last month spent more by the same day (its first, so always in the window), so this month's spending is not "up" and Suu takes the savings-rate path.
    await createTransaction({
      type: 'expense',
      accountId: bank.id,
      categoryId: food,
      amountMinor: 5000000,
      date: lastMonth,
    });
    await createTransaction({
      type: 'income',
      accountId: bank.id,
      categoryId: salary,
      amountMinor: 10000000,
      date,
    });
    await createTransaction({
      type: 'expense',
      accountId: bank.id,
      categoryId: food,
      amountMinor: 1000000,
      date,
    });
    await createTransaction({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: pot.id,
      amountMinor: 6000000,
      date,
    });
  });

  it('carries the savings figure and segment while hiding is off', async () => {
    await setHideSensitiveAmounts(false);
    const data = await getThisMonthWidgetData();
    expect(data.hideSavings).toBe(false);
    expect(data.savedMinor).toBe(6000000);
    expect(data.slices.saved).toBeCloseTo(0.6);
    expect(texts(ThisMonthWidget(data))).toContain('Saved');
  });

  it('drops the figure, the segment and the Saved figure while hiding is on, keeping Free honest', async () => {
    await setHideSensitiveAmounts(true);
    const data = await getThisMonthWidgetData();
    expect(data.hideSavings).toBe(true);
    expect(data.savedMinor).toBe(0);
    expect(data.slices.saved).toBe(0);
    expect(data.slices.free).toBeCloseTo(0.3);
    // As on Home's card: this month leaves ₹30,000, but last month went ₹50,000 over (spending, no income),
    // and that shortfall carries in.
    expect(data.freeMinor).toBe(3000000 - 5000000);
    const widget = ThisMonthWidget(data);
    const shown = texts(widget);
    expect(widget.props.children).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          props: expect.objectContaining({ style: expect.objectContaining({ height: 8 }) }),
        }),
      ])
    );
    expect(shown).not.toContain('Saved');
    expect(shown).toContain('Short by');
    expect(shown).toContain(formatMoney(Math.abs(data.freeMinor)));
    expect(shown).not.toContain(formatMoney(6000000));
  });

  it('builds the month it is given, not always the real current one', async () => {
    await setHideSensitiveAmounts(false);
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15);
    // Warm the cache with the real month first: the shared comparison must not leak into another month.
    const current = await getThisMonthWidgetData(now);
    const previous = await getThisMonthWidgetData(lastMonth);
    expect(current.spentMinor).toBe(1000000);
    expect(previous.spentMinor).toBe(5000000);
    expect(previous.monthLabel).toBe(lastMonth.toLocaleDateString(undefined, { month: 'long' }));
  });

  it('leaves spending in savings/investment categories out of Spent while hiding is on, as Home does', async () => {
    const now = new Date();
    const month = new Date(now.getFullYear(), now.getMonth() - 2, 15);
    const date = toLocalIsoDate(month);
    const bank = (await mockTestDb.getFirstAsync<{ id: string }>(
      `SELECT id FROM accounts WHERE name = 'Bank'`
    ))!.id;
    const food = (await mockTestDb.getFirstAsync<{ id: string }>(
      `SELECT id FROM categories WHERE name = 'Food'`
    ))!.id;
    const invest = (await createCategory({ name: 'Investments', kind: 'expense', isSensitive: true })).id;
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 200000,
      date,
    });
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: invest,
      amountMinor: 900000,
      date,
    });

    await setHideSensitiveAmounts(false);
    expect((await getThisMonthWidgetData(month)).spentMinor).toBe(1100000);
    await setHideSensitiveAmounts(true);
    expect((await getThisMonthWidgetData(month)).spentMinor).toBe(200000);
  });

  it('Suu’s widget line stops naming a saved share while hiding is on', async () => {
    await setHideSensitiveAmounts(true);
    const { line } = await getSuuWidgetData();
    expect(line).toBe('Spending is below income.');
  });

  it('Suu’s widget line sets the month so far against the same days of last month', async () => {
    await setHideSensitiveAmounts(false);
    const bank = await createAccount({ name: 'Suu test', type: 'bank', openingBalanceMinor: 0 });
    const food = await createCategory({ name: 'Suu food', kind: 'expense' });
    const salary = await createCategory({ name: 'Suu salary', kind: 'income' });
    const add = (type: 'expense' | 'income', categoryId: string, amountMinor: number, date: string) =>
      createTransaction({ type, accountId: bank.id, categoryId, amountMinor, date });
    await add('income', salary.id, 1000000, '2089-05-01');
    await add('expense', food.id, 20000, '2089-05-03');
    // Twice as much by the 10th as last month, though the whole of last month was far more.
    await add('expense', food.id, 10000, '2089-04-03');
    await add('expense', food.id, 500000, '2089-04-25');
    const { line } = await getSuuWidgetData(new Date(2089, 4, 10));
    expect(line).toContain('mostly Suu food');
  });
});
