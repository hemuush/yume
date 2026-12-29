/**
 * Moving money you had before Yume into savings never makes a month short, nor the ones after it; moving more than
 * there ever was still does.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import {
  getCarryInMinor,
  getOlderMoney,
  getPeriodSummary,
  getSetAside,
  getStillToPayThisMonth,
} from '@/db/reports';
import { prepareAnnualBill } from '@/db/annualBills';
import { createRecurringRule } from '@/db/recurring';
import { contributeToGoal, createSavingsGoal } from '@/db/savingsGoals';
import { runOlderMoney } from '@/db/setAside';
import { setActualBalance } from '@/db/balanceCorrections';
import { setDefaultCurrency } from '@/db/settings';

const month = (key: string) => ({ start: `${key}-01`, end: `${key}-${key.endsWith('-11') ? 30 : 31}` });
/** What Home leads with before bills. */
async function leftToSpend(key: string) {
  const range = month(key);
  const [carry, summary, older] = [
    await getCarryInMinor(range.start),
    await getPeriodSummary(range),
    await getOlderMoney(range),
  ];
  return carry + summary.netMinor + older.usedMinor;
}

describe('runOlderMoney', () => {
  const row = (m: string, keptMinor: number, savedMinor: number) => ({ month: m, keptMinor, savedMinor });

  it('uses a month’s own money first', () => {
    expect([...runOlderMoney([row('2026-11', 50, 100)], 200)]).toEqual([['2026-11', 50]]);
    expect([...runOlderMoney([row('2026-10', 30, 0), row('2026-11', 50, 100)], 200)]).toEqual([
      ['2026-11', 20],
    ]);
    expect(runOlderMoney([row('2026-11', 50, 50)], 200).size).toBe(0);
  });

  it('never uses more than there was, or what spending already took', () => {
    expect(runOlderMoney([row('2026-11', 50, 100)], 20).get('2026-11')).toBe(20);
    expect(runOlderMoney([row('2026-11', -30, 100)], 200).get('2026-11')).toBe(100);
    expect(runOlderMoney([row('2026-11', -30, 100)], 60).get('2026-11')).toBe(30);
    expect(runOlderMoney([row('2026-11', 50, 100)], 0).size).toBe(0);
    expect(runOlderMoney([row('2026-11', 50, 100)], -500).size).toBe(0);
  });

  it('puts it back first when money comes out of savings again', () => {
    const used = runOlderMoney([row('2026-11', 50, 100), row('2026-12', 0, -70)], 200);
    expect(used.get('2026-12')).toBe(-50);
  });
});

describe('opening balances moved into savings', () => {
  let bank: string;
  let deposit: string;
  let salary: string;

  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
    await setDefaultCurrency('INR');
    bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 20000000 })).id;
    deposit = (await createAccount({ name: 'FD', type: 'savings', openingBalanceMinor: 0 })).id;
    await createAccount({ name: 'Card', type: 'credit_card', openingBalanceMinor: -900000 });
    salary = (await createCategory({ name: 'Salary', kind: 'income' })).id;
    await createTransaction({
      type: 'income',
      accountId: bank,
      categoryId: salary,
      amountMinor: 5000000,
      date: '2026-11-01',
    });
  });

  const move = (from: string, to: string, amountMinor: number, date: string) =>
    createTransaction({ type: 'transfer', accountId: from, toAccountId: to, amountMinor, date });

  it('leaves the month as it was while the month can pay for it', async () => {
    expect(await leftToSpend('2026-11')).toBe(5000000);
    const small = await move(bank, deposit, 1000000, '2026-11-05');
    expect(await leftToSpend('2026-11')).toBe(4000000);
    expect(await getCarryInMinor('2026-12-01')).toBe(4000000);
    await mockTestDb.runAsync('DELETE FROM transactions WHERE id = ?', [small.id]);
  });

  it('is not short after ₹1,00,000 of older money moves, then or next month', async () => {
    await move(bank, deposit, 10000000, '2026-11-10');
    expect(await leftToSpend('2026-11')).toBe(0);
    expect(await getOlderMoney(month('2026-11'))).toEqual({ usedMinor: 5000000, leftMinor: 15000000 });
    expect(await getCarryInMinor('2026-12-01')).toBe(0);
    expect(await getCarryInMinor('2027-06-01')).toBe(0);
  });

  it('adds up over a year too', async () => {
    const year = { start: '2026-01-01', end: '2026-12-31' };
    const summary = await getPeriodSummary(year);
    expect(summary.netMinor + (await getOlderMoney(year)).usedMinor).toBe(
      await getCarryInMinor('2027-01-01')
    );
  });

  it('is short once more moves than there was', async () => {
    await move(bank, deposit, 16000000, '2026-12-05');
    expect(await leftToSpend('2026-12')).toBe(-1000000);
    expect((await getOlderMoney(month('2026-12'))).leftMinor).toBe(0);
  });
});

describe('money found by setting an account’s actual balance', () => {
  it('is older money too: moving it into savings makes no month short', async () => {
    await mockTestDb.execAsync('DELETE FROM transactions; DELETE FROM accounts;');
    const bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 0 })).id;
    const fd = (await createAccount({ name: 'FD', type: 'savings', openingBalanceMinor: 0 })).id;
    await setActualBalance(bank, 10000000, '2029-01-02');
    await createTransaction({
      type: 'transfer',
      accountId: bank,
      toAccountId: fd,
      amountMinor: 10000000,
      date: '2029-01-05',
    });
    expect(await leftToSpend('2029-01')).toBe(0);
    // What was found missing is not there to be moved.
    await setActualBalance(bank, -3000000, '2029-01-06');
    expect(await leftToSpend('2029-01')).toBe(-3000000);
  });
});

describe('money still in the account but spoken for', () => {
  const TODAY = '2028-11-10';
  let bank: string;
  let fund: string;
  let rent: string;

  beforeAll(async () => {
    await mockTestDb.execAsync('DELETE FROM transactions; DELETE FROM accounts;');
    bank = (await createAccount({ name: 'Salary bank', type: 'bank', openingBalanceMinor: 5000000 })).id;
    fund = (await createAccount({ name: 'Fund', type: 'savings', tracked: true, openingBalanceMinor: 0 })).id;
    rent = (await createCategory({ name: 'Insurance', kind: 'expense' })).id;
  });

  const goal = async (accountId: string, amountMinor: number) => {
    const g = await createSavingsGoal({
      name: 'Trip',
      targetAmountMinor: 4000000,
      targetDate: null,
      linkedAccountId: accountId,
      reservesAccount: true,
    });
    await contributeToGoal(g.id, amountMinor);
    return g.id;
  };

  it('counts what goals keep in everyday accounts, not in savings, and no more than is there', async () => {
    expect(await getSetAside(TODAY)).toEqual({ goalsMinor: 0, comingMinor: 0 });
    await goal(bank, 2000000);
    const pot = (await createAccount({ name: 'Pot', type: 'savings', openingBalanceMinor: 900000 })).id;
    await goal(pot, 900000);
    expect((await getSetAside(TODAY)).goalsMinor).toBe(2000000);

    const spent = await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: rent,
      amountMinor: 4000000,
      date: '2028-11-02',
    });
    expect((await getSetAside(TODAY)).goalsMinor).toBe(1000000);
    await mockTestDb.runAsync('DELETE FROM transactions WHERE id = ?', [spent.id]);
  });

  it('counts SIPs still to come this month, every run, until they are recorded', async () => {
    const rule = {
      type: 'transfer' as const,
      accountId: bank,
      toAccountId: fund,
      amountMinor: 1000000,
      intervalCount: 1,
    };
    await createRecurringRule({ ...rule, frequency: 'monthly', nextRunDate: '2028-11-25' });
    await createRecurringRule({ ...rule, frequency: 'monthly', nextRunDate: '2028-12-05' });
    expect((await getSetAside(TODAY)).comingMinor).toBe(1000000);
    await createRecurringRule({
      ...rule,
      amountMinor: 1000,
      frequency: 'weekly',
      nextRunDate: '2028-11-14',
    });
    expect((await getSetAside(TODAY)).comingMinor).toBe(1003000);
    // Moving on past the month (recorded or skipped) stops it being taken off again.
    await mockTestDb.runAsync(`UPDATE recurring_rules SET next_run_date = '2028-12-25'`);
    expect((await getSetAside(TODAY)).comingMinor).toBe(0);
  });

  it('does not take a yearly bill off twice in the month it falls due', async () => {
    const before = (await getSetAside(TODAY)).goalsMinor;
    const bill = await createRecurringRule({
      type: 'expense',
      accountId: bank,
      categoryId: rent,
      amountMinor: 1200000,
      frequency: 'yearly',
      intervalCount: 1,
      nextRunDate: '2028-11-20',
    });
    await contributeToGoal(await prepareAnnualBill(bill.id, { accountId: bank }), 1200000);
    expect((await getSetAside(TODAY)).goalsMinor).toBe(before);
    expect(await getStillToPayThisMonth(TODAY)).toBe(1200000);
    // In the months before, it is money being kept.
    expect((await getSetAside('2028-10-10')).goalsMinor).toBe(before + 1200000);
  });

  it('counts a payment into savings still waiting past its date, with the amount set for it alone', async () => {
    const rule = await createRecurringRule({
      type: 'transfer',
      accountId: bank,
      toAccountId: fund,
      amountMinor: 1000,
      intervalCount: 1,
      frequency: 'monthly',
      nextRunDate: '2028-11-05',
      postingMode: 'confirm',
    });
    await mockTestDb.runAsync('UPDATE recurring_rules SET next_amount_minor = 700 WHERE id = ?', [rule.id]);
    expect((await getSetAside(TODAY)).comingMinor).toBe(700);
    // On the last day of the month, and never once it is paused.
    expect((await getSetAside('2028-11-30')).comingMinor).toBe(700);
    await mockTestDb.runAsync('UPDATE recurring_rules SET active = 0 WHERE id = ?', [rule.id]);
    expect((await getSetAside(TODAY)).comingMinor).toBe(0);
  });

  it('leaves out a transfer to another everyday account: that money is still there to spend', async () => {
    const wallet = (await createAccount({ name: 'Wallet', type: 'wallet', openingBalanceMinor: 0 })).id;
    const before = await getSetAside(TODAY);
    await createRecurringRule({
      type: 'transfer',
      accountId: bank,
      toAccountId: wallet,
      amountMinor: 70000,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2028-11-20',
    });
    expect(await getSetAside(TODAY)).toEqual(before);
  });

  it('leaves out moves between two savings accounts, and goals kept in another currency', async () => {
    const before = await getSetAside(TODAY);
    const pot = (await createAccount({ name: 'Pot 2', type: 'savings', openingBalanceMinor: 0 })).id;
    await createRecurringRule({
      type: 'transfer',
      accountId: pot,
      toAccountId: fund,
      amountMinor: 5000,
      intervalCount: 1,
      frequency: 'monthly',
      nextRunDate: '2028-11-20',
    });
    const usd = (
      await createAccount({ name: 'USD', type: 'bank', currency: 'USD', openingBalanceMinor: 900000 })
    ).id;
    const id = await goal(usd, 1000).catch(() => null);
    expect(await getSetAside(TODAY)).toEqual(before);
    if (id) await mockTestDb.runAsync('DELETE FROM savings_goals WHERE id = ?', [id]);
  });
});
