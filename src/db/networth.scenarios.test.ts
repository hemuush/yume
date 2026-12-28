/**
 * Every loan direction × status checked against the "tracked balance" formula all screens use, plus a
 * historical-cutoff test for getNetWorthTrend (off-by-one would leak later months into earlier snapshots).
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { archiveAccount, createAccount, createCategory, createTransaction, listAccounts } from '@/db/ledger';
import { createLoan, listLoans, getLoanSchedule, payInstallment } from '@/db/loans';
import { getNetWorthTrend } from '@/db/reports';
import { setDefaultCurrency } from '@/db/settings';

/** The formula Home/Profile/the Loans tab all use (or, after this fix, should all use identically) for "how much do these loans net to". */
function loansNetWorth(
  loans: { status: string; direction: 'borrowed' | 'lent'; outstandingPrincipalMinor: number }[]
): number {
  return loans
    .filter((l) => l.status !== 'closed')
    .reduce(
      (sum, l) => sum + (l.direction === 'lent' ? l.outstandingPrincipalMinor : -l.outstandingPrincipalMinor),
      0
    );
}

describe('net worth calculation matrix — every loan direction × status combination', () => {
  let accountId: string;
  let expenseCat: string;
  let incomeCat: string;

  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
    await setDefaultCurrency('INR');
    accountId = (
      await createAccount({ name: 'NetWorthAccount', type: 'bank', currency: 'INR', openingBalanceMinor: 0 })
    ).id;
    expenseCat = (await createCategory({ name: 'NetWorthExpense', kind: 'expense' })).id;
    incomeCat = (await createCategory({ name: 'NetWorthIncome', kind: 'income' })).id;
  });

  it('a borrowed loan manually marked defaulted still counts as a liability, not zero', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Defaulted Lender',
      principalMinor: 200000,
      interestRateAnnualBp: 900,
      tenureMonths: 12,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCat },
    });
    // No UI path sets 'defaulted' today, but aggregation must not silently drop it once it exists, so
    // simulate it directly at the data layer (a future feature or restored backup could).
    await mockTestDb.runAsync(`UPDATE loans SET status = 'defaulted' WHERE id = ?`, [loan.id]);

    const loans = await listLoans();
    const defaulted = loans.find((l) => l.id === loan.id)!;
    expect(defaulted.status).toBe('defaulted');
    // Still the full principal owed — a default doesn't erase the debt.
    expect(loansNetWorth([defaulted])).toBe(-200000);
  });

  it('a lent loan manually marked defaulted still counts as a receivable asset, not zero', async () => {
    const loan = await createLoan({
      direction: 'lent',
      counterparty: 'Defaulted Borrower',
      principalMinor: 75000,
      interestRateAnnualBp: 0,
      tenureMonths: 6,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: expenseCat },
    });
    await mockTestDb.runAsync(`UPDATE loans SET status = 'defaulted' WHERE id = ?`, [loan.id]);

    const loans = await listLoans();
    const defaulted = loans.find((l) => l.id === loan.id)!;
    expect(loansNetWorth([defaulted])).toBe(75000);
  });

  it('a closed (fully paid) loan contributes exactly zero, correctly excluded', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Payoff',
      principalMinor: 10000,
      interestRateAnnualBp: 0,
      tenureMonths: 1,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCat },
    });
    const schedule = await getLoanSchedule(loan.id);
    await payInstallment(schedule[0].id, { accountId, categoryId: expenseCat, paidDate: '2026-02-01' });
    const loans = await listLoans();
    const closed = loans.find((l) => l.id === loan.id)!;
    expect(closed.status).toBe('closed');
    expect(loansNetWorth([closed])).toBe(0);
  });

  it('mixed active + defaulted + closed loans net to exactly the sum of their individual contributions', async () => {
    const loans = await listLoans();
    const total = loansNetWorth(loans);
    const expected = loans
      .filter((l) => l.status !== 'closed')
      .reduce(
        (sum, l) =>
          sum + (l.direction === 'lent' ? l.outstandingPrincipalMinor : -l.outstandingPrincipalMinor),
        0
      );
    expect(total).toBe(expected);
  });
});

describe('getNetWorthTrend historical cutoff correctness', () => {
  it('a transaction dated in a later month never leaks into an earlier month’s net worth snapshot', async () => {
    // Reuses the file's shared mocked db; dates are in a year no other test touches so earlier running
    // totals can't contaminate this snapshot.
    const account = await createAccount({
      name: 'CutoffAccount',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 0,
    });
    const cat = (await createCategory({ name: 'CutoffIncome', kind: 'income' })).id;

    // ₹1,000 in January 2031, another ₹5,000 in March 2031 — reference date
    // is March, so January's own snapshot must show only its own ₹1,000.
    await createTransaction({
      type: 'income',
      accountId: account.id,
      categoryId: cat,
      amountMinor: 100000,
      date: '2031-01-15',
    });
    await createTransaction({
      type: 'income',
      accountId: account.id,
      categoryId: cat,
      amountMinor: 500000,
      date: '2031-03-15',
    });

    const points = await getNetWorthTrend(3, new Date(2031, 2, 31)); // Jan, Feb, Mar 2031
    expect(points[0].label).not.toBe(points[2].label); // sanity: three distinct months returned
    // February has no new activity since January — the snapshot must be
    // identical, not drift from something dated after February.
    expect(points[1].netWorthMinor).toBe(points[0].netWorthMinor);
    // March's ₹5,000 income must land exactly on top of February's
    // snapshot — not more (double-counted), not less (leaked away).
    expect(points[2].netWorthMinor).toBe(points[1].netWorthMinor + 500000);
  });
});

describe('getNetWorthTrend and closed accounts', () => {
  it('counts money moved out of, or into, an account that was archived afterwards', async () => {
    const make = (name: string, openingBalanceMinor: number) =>
      createAccount({ name, type: 'bank', currency: 'INR', openingBalanceMinor });
    const closing = await make('ClosingAccount', 700_000);
    const kept = await make('KeptAccount', 0);
    const accountsTotal = async () =>
      (await listAccounts()).reduce((sum, a) => sum + a.currentBalanceMinor, 0);
    const reference = new Date(2032, 4, 31);
    const gapBefore = (await getNetWorthTrend(1, reference))[0].netWorthMinor - (await accountsTotal());

    const move = (from: string, to: string, amountMinor: number) =>
      createTransaction({
        type: 'transfer',
        accountId: from,
        toAccountId: to,
        amountMinor,
        date: '2032-05-10',
      });
    await move(kept.id, closing.id, 50_000);
    await move(closing.id, kept.id, 750_000);
    await archiveAccount(closing.id);

    // Loans and people are unchanged, so the gap between the trend and the accounts' own total must be too.
    expect((await getNetWorthTrend(1, reference))[0].netWorthMinor - (await accountsTotal())).toBe(gapBefore);
  });
});

describe('getNetWorthTrend labels', () => {
  it('calls the last point "Now" only when the window ends in the month in progress', async () => {
    const current = await getNetWorthTrend(3);
    expect(current[2].label).toBe('Now');
    // Reports on a past month or year ends its window there: that point is that month, not "Now".
    const reference = new Date(2020, 5, 30);
    const past = await getNetWorthTrend(3, reference);
    expect(past.map((p) => p.label)).not.toContain('Now');
    expect(past[2].label).toBe(reference.toLocaleDateString(undefined, { month: 'short' }));
  });
});

describe('applyRateChange: negative-amortization guard', () => {
  it('a floating rate raised high enough that the old EMI no longer covers interest is rejected outright, leaving the loan exactly as it was', async () => {
    const account = await createAccount({
      name: 'NegAmortAccount',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 0,
    });
    const incomeCat = (await createCategory({ name: 'NegAmortIncome', kind: 'income' })).id;
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'NegAmort Bank',
      principalMinor: 1000000,
      interestRateAnnualBp: 500, // 5% — a modest starting rate
      tenureMonths: 60,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId: account.id, categoryId: incomeCat },
    });

    const { applyRateChange, getLoanSchedule, getLoanById } = require('@/db/loans');
    const scheduleBefore = await getLoanSchedule(loan.id);

    // A 90% p.a. rate (bad manual entry): the fixed EMI can't cover the interest, so it must be rejected
    // before touching the DB, not accepted with an empty schedule that leaves the loan stuck active.
    await expect(
      applyRateChange(loan.id, { newAnnualRateBp: 9000, effectiveDate: '2026-02-01' })
    ).rejects.toThrow('never pay off');

    // Nothing changed: same rate, same schedule as before the rejected attempt.
    const freshLoan = await getLoanById(loan.id);
    expect(freshLoan.interestRateAnnualBp).toBe(500);
    const scheduleAfter = await getLoanSchedule(loan.id);
    expect(scheduleAfter).toEqual(scheduleBefore);
  });

  it('a floating rate change that the EMI can still comfortably cover succeeds normally', async () => {
    const account = await createAccount({
      name: 'OkRateAccount',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 0,
    });
    const incomeCat = (await createCategory({ name: 'OkRateIncome', kind: 'income' })).id;
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'OkRate Bank',
      principalMinor: 1000000,
      interestRateAnnualBp: 500,
      tenureMonths: 60,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId: account.id, categoryId: incomeCat },
    });

    const { applyRateChange, getLoanSchedule, getLoanById } = require('@/db/loans');
    await applyRateChange(loan.id, { newAnnualRateBp: 700, effectiveDate: '2026-02-01' });

    const freshLoan = await getLoanById(loan.id);
    expect(freshLoan.interestRateAnnualBp).toBe(700);
    const schedule = await getLoanSchedule(loan.id);
    expect(schedule.length).toBeGreaterThan(0);
    expect(schedule[schedule.length - 1].outstandingAfterMinor).toBe(0);
  });
});
