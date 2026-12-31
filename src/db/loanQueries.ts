import { assertValidIsoDate, toLocalIsoDate } from '@/lib/date';
import { LoanPaymentRow, LoanRateChangeRow, LoanRow } from './rows';
import { getDb } from './client';
import { cachedRows } from './readCache';
import { Loan, LoanPayment } from '@/types';

import { rowToLoan, LOAN_SELECT, rowToLoanPayment } from './loanRows';

/** Reading loans: lists, schedules, progress and what is due next (re-exported from ./loans). */

export function listLoans(): Promise<Loan[]> {
  return cachedRows('loans', async () => {
    const db = await getDb();
    const rows = await db.getAllAsync<LoanRow & { next_due_date: string | null }>(
      `${LOAN_SELECT} ORDER BY l.created_at DESC`
    );
    return rows.map(rowToLoan);
  });
}

export interface LoanProgress {
  loanId: string;
  /** Installments marked paid — including ones paid before the loan was entered. */
  paidCount: number;
  /** Installments on the schedule, paid or pending. */
  totalCount: number;
  /** The earliest pending installment's due date and amount; null once nothing is pending. */
  nextDueDate: string | null;
  nextEmiMinor: number | null;
  /** The final pending installment's date, only if it clears principal. Null for absent/incomplete schedules. */
  lastDueDate: string | null;
  /** Interest still to be paid across the pending installments (0 once nothing is pending). */
  pendingInterestMinor: number;
  /** Unpaid installments dated before today, and what they come to. */
  overdueCount?: number;
  overdueMinor?: number;
}

/**
 * Every loan's schedule progress in one grouped query (Plan: paid count + next EMI), not a read per loan.
 * The next EMI amount is the pending installment's own: a loan's last installment usually differs.
 */
export function getLoanProgress(): Promise<LoanProgress[]> {
  const today = toLocalIsoDate(new Date());
  // What is overdue changes with the day, not only with a write, so each day is read afresh.
  return cachedRows(`loanProgress:${today}`, () => readLoanProgress(today));
}

async function readLoanProgress(today: string): Promise<LoanProgress[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    loan_id: string;
    paid_count: number;
    total_count: number;
    next_due_date: string | null;
    next_emi_minor: number | null;
    last_due_date: string | null;
    pending_interest_minor: number;
    overdue_count: number;
    overdue_minor: number;
  }>(
    `SELECT l.id AS loan_id,
       (SELECT COUNT(*) FROM loan_payments p WHERE p.loan_id = l.id AND p.status = 'paid') AS paid_count,
       (SELECT COUNT(*) FROM loan_payments p WHERE p.loan_id = l.id) AS total_count,
       (SELECT p.due_date FROM loan_payments p WHERE p.loan_id = l.id AND p.status IN ('pending', 'overdue')
          ORDER BY p.installment_number ASC LIMIT 1) AS next_due_date,
       (SELECT p.emi_amount_minor FROM loan_payments p WHERE p.loan_id = l.id AND p.status IN ('pending', 'overdue')
          ORDER BY p.installment_number ASC LIMIT 1) AS next_emi_minor,
       (SELECT CASE WHEN p.outstanding_after_minor = 0 THEN p.due_date ELSE NULL END
          FROM loan_payments p WHERE p.loan_id = l.id AND p.status IN ('pending', 'overdue')
          ORDER BY p.installment_number DESC LIMIT 1) AS last_due_date,
       (SELECT COALESCE(SUM(p.interest_component_minor), 0) FROM loan_payments p
          WHERE p.loan_id = l.id AND p.status IN ('pending', 'overdue')) AS pending_interest_minor,
       (SELECT COUNT(*) FROM loan_payments p WHERE p.loan_id = l.id AND p.status IN ('pending', 'overdue')
          AND p.due_date < ?) AS overdue_count,
       (SELECT COALESCE(SUM(p.emi_amount_minor), 0) FROM loan_payments p
          WHERE p.loan_id = l.id AND p.status IN ('pending', 'overdue') AND p.due_date < ?) AS overdue_minor
     FROM loans l`,
    [today, today]
  );
  return rows.map((r) => ({
    loanId: r.loan_id,
    paidCount: r.paid_count,
    totalCount: r.total_count,
    nextDueDate: r.next_due_date ?? null,
    nextEmiMinor: r.next_emi_minor ?? null,
    lastDueDate: r.last_due_date ?? null,
    pendingInterestMinor: r.pending_interest_minor,
    ...(r.overdue_count ? { overdueCount: r.overdue_count, overdueMinor: r.overdue_minor } : {}),
  }));
}

export async function listLoansForPerson(personId: string): Promise<Loan[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LoanRow & { next_due_date: string | null }>(
    `${LOAN_SELECT} WHERE l.person_id = ? ORDER BY l.created_at DESC`,
    [personId]
  );
  return rows.map(rowToLoan);
}

export async function getLoanById(id: string): Promise<Loan | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<LoanRow & { next_due_date: string | null }>(
    `${LOAN_SELECT} WHERE l.id = ?`,
    [id]
  );
  return row ? rowToLoan(row) : null;
}

export async function getLoanSchedule(loanId: string): Promise<LoanPayment[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LoanPaymentRow>(
    'SELECT * FROM loan_payments WHERE loan_id = ? ORDER BY installment_number ASC',
    [loanId]
  );
  return rows.map(rowToLoanPayment);
}

/** The built-in spending category a late fee is filed under. */
export const LATE_FEE_CATEGORY = 'Fees & Charges';

/** What paying a loan's next EMI needs — see getLoanPaymentContext. */
export interface LoanPaymentContext {
  direction: Loan['direction'];
  installment: LoanPayment;
  account: { id: string; name: string } | null;
  /** Every account this EMI could go on instead. */
  accounts: { id: string; name: string }[];
  categoryId: string | null;
  /** Fees & Charges, for a late fee; null on a loan you gave, or when it is gone. */
  feeCategoryId: string | null;
  /** The loan names an account that's since archived or gone, so `account` is a stand-in. */
  linkedAccountMissing: boolean;
}

/**
 * A loan's next unpaid EMI plus the account (linked, else first) and category ("Loan EMI"/"Loan Repayment")
 * the loan's own screen would use. Null when nothing is left to pay.
 */
export async function getLoanPaymentContext(loanId: string): Promise<LoanPaymentContext | null> {
  const db = await getDb();
  const loan = await db.getFirstAsync<{ direction: 'borrowed' | 'lent'; linked_account_id: string | null }>(
    'SELECT direction, linked_account_id FROM loans WHERE id = ?',
    [loanId]
  );
  if (!loan) return null;
  const next = await db.getFirstAsync<LoanPaymentRow>(
    `SELECT * FROM loan_payments WHERE loan_id = ? AND status IN ('pending', 'overdue') ORDER BY installment_number ASC LIMIT 1`,
    [loanId]
  );
  if (!next) return null;
  // Savings accounts can't pay or receive an EMI directly (assertSpendableAccount), so they're never offered.
  const accounts = await db.getAllAsync<{ id: string; name: string }>(
    `SELECT id, name FROM accounts WHERE archived = 0 AND type != 'savings'
       AND currency = COALESCE((SELECT value FROM settings WHERE key = 'default_currency'), 'INR') ORDER BY created_at ASC`
  );
  const account = accounts.find((a) => a.id === loan.linked_account_id) ?? accounts[0] ?? null;
  const kind = loan.direction === 'borrowed' ? 'expense' : 'income';
  const categories = await db.getAllAsync<{ id: string; name: string }>(
    'SELECT id, name FROM categories WHERE kind = ? AND archived = 0 ORDER BY name COLLATE NOCASE',
    [kind]
  );
  // Only the built-in category for this direction, as the loan's own screen does: an arbitrary first one would
  // misfile the payment, so without it Pay stays off.
  const category =
    categories.find((c) => c.name === (kind === 'expense' ? 'Loan EMI' : 'Loan Repayment')) ?? null;
  const linkedAccountMissing =
    !!loan.linked_account_id && !accounts.some((a) => a.id === loan.linked_account_id);
  return {
    direction: loan.direction,
    installment: rowToLoanPayment(next),
    account,
    accounts,
    categoryId: category?.id ?? null,
    feeCategoryId: categories.find((c) => c.name === LATE_FEE_CATEGORY)?.id ?? null,
    linkedAccountMissing,
  };
}

export interface LoanRateChange {
  id: string;
  loanId: string;
  oldRateAnnualBp: number;
  newRateAnnualBp: number;
  effectiveDate: string;
  mode: 'keepEmi' | 'keepTenure';
  oldEmiAmountMinor: number;
  newEmiAmountMinor: number;
}

/** Every recorded rate change for a loan, most recent effective date first — the answer to "when did this actually change". */
export async function getLoanRateHistory(loanId: string): Promise<LoanRateChange[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LoanRateChangeRow>(
    'SELECT * FROM loan_rate_changes WHERE loan_id = ? ORDER BY effective_date DESC, created_at DESC',
    [loanId]
  );
  return rows.map((row) => ({
    id: row.id,
    loanId: row.loan_id,
    oldRateAnnualBp: row.old_rate_annual_bp,
    newRateAnnualBp: row.new_rate_annual_bp,
    effectiveDate: row.effective_date,
    mode: row.mode,
    oldEmiAmountMinor: row.old_emi_amount_minor,
    newEmiAmountMinor: row.new_emi_amount_minor,
  }));
}

export interface NextDueInstallment {
  loanId: string;
  counterparty: string;
  emiAmountMinor: number;
  dueDate: string;
}

/** The nearest unpaid installment across non-closed borrowed loans (due on or after `from`, when given), for a Home-screen reminder. */
export async function getNextDueInstallment(from?: string): Promise<NextDueInstallment | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    emi_amount_minor: number;
    due_date: string;
    loan_id: string;
    counterparty: string;
  }>(
    `SELECT lp.emi_amount_minor as emi_amount_minor, lp.due_date as due_date, l.id as loan_id, l.counterparty as counterparty
     FROM loan_payments lp
     JOIN loans l ON l.id = lp.loan_id
     WHERE lp.status IN ('pending', 'overdue') AND l.direction = 'borrowed' AND l.status != 'closed'${from ? ' AND lp.due_date >= ?' : ''}
     ORDER BY lp.due_date ASC
     LIMIT 1`,
    from ? [from] : []
  );
  if (!row) return null;
  return {
    loanId: row.loan_id,
    counterparty: row.counterparty,
    emiAmountMinor: row.emi_amount_minor,
    dueDate: row.due_date,
  };
}

/** Every unpaid EMI of a borrowed loan due up to `through`, late ones included, soonest first. */
export async function listUnpaidEmis(through: string): Promise<NextDueInstallment[]> {
  assertValidIsoDate(through);
  const db = await getDb();
  return db.getAllAsync<NextDueInstallment>(
    `SELECT l.id AS loanId, l.counterparty AS counterparty, p.emi_amount_minor AS emiAmountMinor, p.due_date AS dueDate
     FROM loan_payments p JOIN loans l ON l.id = p.loan_id
     WHERE p.status IN ('pending', 'overdue') AND l.direction = 'borrowed' AND l.status != 'closed' AND p.due_date <= ?
     ORDER BY p.due_date, l.id, p.installment_number`,
    [through]
  );
}

/** All unpaid borrowed installments through the forecast horizon, including overdue rows. */
export async function listPendingLoanPayments(untilDate: string): Promise<LoanPayment[]> {
  assertValidIsoDate(untilDate);
  const db = await getDb();
  const rows = await db.getAllAsync<LoanPaymentRow>(
    `SELECT p.* FROM loan_payments p JOIN loans l ON l.id = p.loan_id
     WHERE l.direction = 'borrowed' AND l.status != 'closed'
       AND p.status IN ('pending', 'overdue') AND p.due_date <= ?
     ORDER BY p.loan_id, p.installment_number`,
    [untilDate]
  );
  return rows.map(rowToLoanPayment);
}
