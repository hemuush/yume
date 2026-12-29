import type { LoanPayment } from '@/types';
import { dayMonthMaybeYear } from '@/lib/dateLabels';

/**
 * The database only ever stores 'pending' for an unpaid EMI (nothing sets 'overdue'), so "overdue" is worked
 * out here from the due date. A stored 'overdue' is still honoured in case it is ever written.
 */
export function isUnpaidInstallment(p: Pick<LoanPayment, 'status'>): boolean {
  return p.status === 'pending' || p.status === 'overdue';
}

/** Unpaid and due before `todayIso` (local YYYY-MM-DD). */
export function isOverdueInstallment(p: Pick<LoanPayment, 'status' | 'dueDate'>, todayIso: string): boolean {
  return isUnpaidInstallment(p) && p.dueDate < todayIso;
}

/** Unpaid EMIs due before `dateIso` and already past: recorded before a prepayment or new rate dated then. */
export function pastDueBefore(schedule: LoanPayment[], dateIso: string, todayIso: string): LoanPayment[] {
  return schedule.filter((p) => isOverdueInstallment(p, dateIso < todayIso ? dateIso : todayIso));
}

/** What to say when `missing` (soonest first) must be recorded before `change` ("A prepayment", "A new rate"). */
export function recordFirstMessage(missing: LoanPayment[], change: string): string {
  const since = dayMonthMaybeYear(missing[0].dueDate);
  return missing.length === 1
    ? `The EMI due ${since} isn’t recorded yet. ${change} now would change what it was.`
    : `${missing.length} EMIs due since ${since} aren’t recorded yet. ${change} now would change what they were.`;
}

/** The button that records several past EMIs together. */
export function recordAllTitle(count: number, lent: boolean): string {
  return lent ? `Record all ${count}` : `Mark all ${count} paid`;
}

/** The lowest-numbered unpaid EMI, whether or not it is overdue yet: the one to pay next. */
export function nextUnpaidInstallment(schedule: LoanPayment[]): LoanPayment | undefined {
  return schedule
    .filter(isUnpaidInstallment)
    .reduce<LoanPayment | undefined>(
      (best, p) => (!best || p.installmentNumber < best.installmentNumber ? p : best),
      undefined
    );
}
