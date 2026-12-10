import { debtShares, loanSegments, nextPayment, summarizeLoans } from './loanTotals';
import type { Loan } from '@/types';
import type { LoanProgress } from '@/db/loans';

const loan = (over: Partial<Loan>): Loan =>
  ({
    id: 'l',
    direction: 'borrowed',
    status: 'active',
    principalMinor: 10000000,
    outstandingPrincipalMinor: 8000000,
    emiAmountMinor: 100000,
    ...over,
  }) as Loan;

const prog = (loanId: string, over: Partial<LoanProgress>): LoanProgress => ({
  loanId,
  paidCount: 1,
  totalCount: 12,
  nextDueDate: '2026-10-05',
  nextEmiMinor: 100000,
  lastDueDate: '2027-09-05',
  pendingInterestMinor: 0,
  ...over,
});

describe('summarizeLoans', () => {
  it('does not claim a debt-free date when a borrowed loan has no payoff schedule', () => {
    const t = summarizeLoans([loan({ id: 'a' }), loan({ id: 'missing' })], { a: prog('a', {}) });
    expect(t.debtFreeDate).toBeNull();
  });
  it('sums borrowed EMIs, interest and the latest debt-free date; keeps lent money apart', () => {
    const loans = [
      loan({ id: 'a', emiAmountMinor: 180700 }),
      loan({ id: 'b', emiAmountMinor: 1819700, outstandingPrincipalMinor: 5000000 }),
      loan({ id: 'c', direction: 'lent', outstandingPrincipalMinor: 300000, emiAmountMinor: 50000 }),
    ];
    const t = summarizeLoans(loans, {
      a: prog('a', { lastDueDate: '2029-04-05', pendingInterestMinor: 1146800 }),
      b: prog('b', { lastDueDate: '2045-01-07', pendingInterestMinor: 100000 }),
    });
    expect(t.emiPerMonthMinor).toBe(180700 + 1819700);
    expect(t.interestLeftMinor).toBe(1246800);
    expect(t.debtFreeDate).toBe('2045-01-07');
    expect(t.youOweMinor).toBe(8000000 + 5000000);
    expect(t.owedToYouMinor).toBe(300000);
    expect(t.activeCount).toBe(3);
  });

  it('leaves closed loans out of the totals and counts them', () => {
    const t = summarizeLoans([loan({ id: 'a' }), loan({ id: 'z', status: 'closed' })], { a: prog('a', {}) });
    expect(t.youOweMinor).toBe(8000000);
    expect(t.activeCount).toBe(1);
    expect(t.closedCount).toBe(1);
  });

  it('has no debt-free date or repaid share with nothing borrowed', () => {
    const t = summarizeLoans([loan({ id: 'c', direction: 'lent' })], {});
    expect(t.debtFreeDate).toBeNull();
    expect(t.repaidFraction).toBe(0);
  });
});

describe('debtShares', () => {
  it('splits what you owe across open borrowed loans, largest first, summing to 1', () => {
    const shares = debtShares([
      loan({ id: 'a', outstandingPrincipalMinor: 1000000 }),
      loan({ id: 'b', outstandingPrincipalMinor: 3000000 }),
      loan({ id: 'c', direction: 'lent', outstandingPrincipalMinor: 9000000 }),
      loan({ id: 'z', status: 'closed', outstandingPrincipalMinor: 0 }),
    ]);
    expect(shares.map((s) => s.id)).toEqual(['b', 'a']);
    expect(shares[0].fraction).toBeCloseTo(0.75);
    expect(shares.reduce((acc, s) => acc + s.fraction, 0)).toBeCloseTo(1);
  });

  it('is empty when nothing is owed', () => {
    expect(debtShares([loan({ id: 'c', direction: 'lent' })])).toEqual([]);
  });
});

describe('loanSegments', () => {
  it('sizes each open borrowed loan by its principal and fills it by what is repaid', () => {
    const segs = loanSegments([
      loan({ id: 'a', principalMinor: 1000, outstandingPrincipalMinor: 750 }),
      loan({ id: 'lent', direction: 'lent' }),
      loan({ id: 'done', status: 'closed' }),
    ]);
    expect(segs).toHaveLength(1);
    expect(segs[0]).toMatchObject({ id: 'a', principalMinor: 1000 });
    expect(segs[0].repaidFraction).toBeCloseTo(0.25);
  });
});

describe('nextPayment', () => {
  it('picks the borrowed loan whose EMI comes first, a late one included, and ignores lent and closed', () => {
    const loans = [
      loan({ id: 'a' }),
      loan({ id: 'b' }),
      loan({ id: 'lent', direction: 'lent' }),
      loan({ id: 'done', status: 'closed' }),
    ];
    const next = nextPayment(loans, {
      a: prog('a', { nextDueDate: '2026-11-01', nextEmiMinor: 111 }),
      b: prog('b', { nextDueDate: '2026-10-01', nextEmiMinor: 222 }),
      lent: prog('lent', { nextDueDate: '2026-01-01' }),
      done: prog('done', { nextDueDate: '2026-01-01' }),
    });
    expect(next).toMatchObject({ dueDate: '2026-10-01', emiMinor: 222 });
    expect(next?.loan.id).toBe('b');
  });

  it('is null when no borrowed loan has an EMI to pay', () => {
    expect(
      nextPayment([loan({ id: 'a' })], { a: prog('a', { nextDueDate: null as unknown as string }) })
    ).toBeNull();
  });
});
