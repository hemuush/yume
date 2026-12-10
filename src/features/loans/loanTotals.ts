import { roundedMinor } from '@/lib/round';
import { payoffFraction } from '@/lib/loan';
import type { LoanProgress } from '@/db/loans';
import type { Loan } from '@/types';

export interface LoanTotals {
  /** Still owed, summed from the whole-rupee figures each card shows. */
  youOweMinor: number;
  owedToYouMinor: number;
  /** What the borrowed loans' EMIs add up to each month. */
  emiPerMonthMinor: number;
  /** Interest still inside the borrowed loans' unpaid EMIs. */
  interestLeftMinor: number;
  /** The last EMI of the borrowed loans: when you're debt-free. */
  debtFreeDate: string | null;
  /** 0–1: share of the borrowed principal already repaid. */
  repaidFraction: number;
  activeCount: number;
  closedCount: number;
}

/** The numbers on the Loans hero. A defaulted loan is still owed, so only closed loans drop out. */
export function summarizeLoans(
  loans: Loan[],
  progress: Record<string, LoanProgress | undefined>
): LoanTotals {
  const active = loans.filter((l) => l.status !== 'closed');
  const borrowed = active.filter((l) => l.direction === 'borrowed');
  const sum = (list: Loan[], pick: (l: Loan) => number) => list.reduce((acc, l) => acc + pick(l), 0);
  const principal = sum(borrowed, (l) => l.principalMinor);
  const outstanding = sum(borrowed, (l) => l.outstandingPrincipalMinor);
  const ends = borrowed.map((l) => progress[l.id]?.lastDueDate).filter((d): d is string => !!d);
  return {
    youOweMinor: sum(borrowed, (l) => roundedMinor(l.outstandingPrincipalMinor)),
    owedToYouMinor: sum(
      active.filter((l) => l.direction === 'lent'),
      (l) => roundedMinor(l.outstandingPrincipalMinor)
    ),
    emiPerMonthMinor: sum(borrowed, (l) => l.emiAmountMinor),
    interestLeftMinor: sum(borrowed, (l) => progress[l.id]?.pendingInterestMinor ?? 0),
    debtFreeDate:
      ends.length > 0 &&
      borrowed.every((l) => l.outstandingPrincipalMinor <= 0 || progress[l.id]?.lastDueDate)
        ? ends.reduce((a, b) => (a > b ? a : b))
        : null,
    repaidFraction: principal > 0 ? payoffFraction(principal, outstanding) : 0,
    activeCount: active.length,
    closedCount: loans.length - active.length,
  };
}

export interface DebtShare {
  id: string;
  /** 0–1: this loan's part of everything still owed. */
  fraction: number;
}

/** How what you owe splits across the open borrowed loans, largest first, for the hero's share bar. */
export function debtShares(loans: Loan[]): DebtShare[] {
  const open = loans
    .filter((l) => l.status !== 'closed' && l.direction === 'borrowed')
    .map((l) => ({ id: l.id, minor: roundedMinor(l.outstandingPrincipalMinor) }))
    .filter((l) => l.minor > 0);
  const total = open.reduce((acc, l) => acc + l.minor, 0);
  if (total <= 0) return [];
  return open.sort((a, b) => b.minor - a.minor).map((l) => ({ id: l.id, fraction: l.minor / total }));
}

/** A borrowed loan counts as "needs paying" when its next EMI is this many days away or less, or already late. */
export const LOAN_ATTENTION_DAYS = 7;

export interface LoanSegment {
  id: string;
  /** What the loan started at: the segment's width in the hero's bar. */
  principalMinor: number;
  /** 0–1: the part of the segment drawn in the loan's colour. */
  repaidFraction: number;
}

/** The hero bar: one segment per open borrowed loan, sized by what it started at and filled by what is repaid. */
export function loanSegments(loans: Loan[]): LoanSegment[] {
  return loans
    .filter((l) => l.status !== 'closed' && l.direction === 'borrowed' && l.principalMinor > 0)
    .map((l) => ({
      id: l.id,
      principalMinor: l.principalMinor,
      repaidFraction: payoffFraction(l.principalMinor, l.outstandingPrincipalMinor),
    }));
}

export interface NextPayment {
  loan: Loan;
  dueDate: string;
  emiMinor: number;
}

/** The borrowed loan whose next EMI comes first (a late one first of all), for the hero's Pay strip. */
export function nextPayment(
  loans: Loan[],
  progress: Record<string, LoanProgress | undefined>
): NextPayment | null {
  let best: NextPayment | null = null;
  for (const loan of loans) {
    if (loan.status === 'closed' || loan.direction !== 'borrowed') continue;
    const p = progress[loan.id];
    const dueDate = p ? p.nextDueDate : loan.nextDueDate;
    if (!dueDate) continue;
    if (!best || dueDate < best.dueDate)
      best = { loan, dueDate, emiMinor: p?.nextEmiMinor ?? loan.emiAmountMinor };
  }
  return best;
}
