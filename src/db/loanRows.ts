import { LoanPaymentRow, LoanRow } from './rows';
import { getDb } from './client';
import { Loan, LoanPayment } from '@/types';
import { addMonthsToIsoDate } from '@/lib/date';

/** Shared by the loan modules: row mappers and the loan query. Not part of the public loans API. */

/**
 * Anchor for regenerated due dates: installment #1's date (never day-clamped; next pending is the fallback).
 * The next pending one could inherit a clamped day (Feb 28) and the action date would drift every due-day.
 */
export async function scheduleAnchor(
  db: Awaited<ReturnType<typeof getDb>>,
  loanId: string,
  nextInstallmentNumber: number,
  fallbackDate: string
): Promise<{ fromDate: string; anchorInstallmentNumber: number }> {
  const first = await db.getFirstAsync<{ due_date: string }>(
    'SELECT due_date FROM loan_payments WHERE loan_id = ? AND installment_number = 1',
    [loanId]
  );
  if (first) {
    // A running loan whose first due date a short month clamped (started 31 Jan, due 28 Feb) still has its own day
    // in the second (31 Mar): count from the start, so a rebuild doesn't stay on the 28th.
    const clamped = await db.getFirstAsync<{ start_date: string; second: string | null }>(
      `SELECT l.start_date, p.due_date AS second FROM loans l
       LEFT JOIN loan_payments p ON p.loan_id = l.id AND p.installment_number = 2 WHERE l.id = ?`,
      [loanId]
    );
    if (
      clamped?.second &&
      first.due_date === addMonthsToIsoDate(clamped.start_date, 1) &&
      clamped.second === addMonthsToIsoDate(clamped.start_date, 2)
    )
      return { fromDate: clamped.start_date, anchorInstallmentNumber: 0 };
    return { fromDate: first.due_date, anchorInstallmentNumber: 1 };
  }
  const nextPending = await db.getFirstAsync<{ due_date: string }>(
    'SELECT due_date FROM loan_payments WHERE loan_id = ? AND installment_number = ?',
    [loanId, nextInstallmentNumber]
  );
  return { fromDate: nextPending?.due_date ?? fallbackDate, anchorInstallmentNumber: nextInstallmentNumber };
}

export function rowToLoan(row: LoanRow & { next_due_date?: string | null }): Loan {
  return {
    id: row.id,
    direction: row.direction,
    counterparty: row.counterparty,
    principalMinor: row.principal_minor,
    interestRateAnnualBp: row.interest_rate_annual_bp,
    tenureMonths: row.tenure_months,
    startDate: row.start_date,
    emiAmountMinor: row.emi_amount_minor,
    outstandingPrincipalMinor: row.outstanding_principal_minor,
    status: row.status,
    linkedAccountId: row.linked_account_id,
    rateType: row.rate_type ?? 'fixed',
    personId: row.person_id ?? null,
    notes: row.notes,
    createdAt: row.created_at,
    nextDueDate: row.next_due_date ?? null,
    assetLabel: row.asset_label ?? null,
    assetValueMinor: row.asset_value_minor ?? null,
  };
}

// Shared by every query returning full Loan rows: joins the earliest pending installment's due date
// so the list screen shows "Next due" without a round-trip per loan.
export const LOAN_SELECT = `
  SELECT l.*,
    (SELECT due_date FROM loan_payments WHERE loan_id = l.id AND status IN ('pending', 'overdue')
     ORDER BY installment_number ASC LIMIT 1) AS next_due_date
  FROM loans l`;

export function rowToLoanPayment(row: LoanPaymentRow): LoanPayment {
  return {
    id: row.id,
    loanId: row.loan_id,
    transactionId: row.transaction_id,
    installmentNumber: row.installment_number,
    dueDate: row.due_date,
    paidDate: row.paid_date,
    emiAmountMinor: row.emi_amount_minor,
    principalComponentMinor: row.principal_component_minor,
    interestComponentMinor: row.interest_component_minor,
    outstandingAfterMinor: row.outstanding_after_minor,
    status: row.status,
  };
}
