import { getDb } from './client';
import type { AppDb } from './dbTypes';
import type { LoanRow } from './rows';
import { rebuildNotificationsAfterCommit } from './afterCommit';
import { scheduleAnchor } from './loanRows';
import { captureRows, restoreRows, type RowSnapshot } from './undoSnapshot';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { assertValidIsoDate, toLocalIsoDate } from '@/lib/date';
import { newId } from '@/lib/id';
import { recalculateAfterPrepayment } from '@/lib/loan';
import { formatMoney } from '@/lib/money';

/**
 * Changes to a loan that rebuild its unpaid EMIs and can be undone: a prepayment, and correcting the EMI or what is
 * owed to the bank's figures. Each keeps the loan as it was just before, so undoing the latest one is exact. Paid EMIs
 * are never touched. Re-exported from ./loans.
 */

type LoanChangeKind = 'prepayment' | 'correction';

/** The parts of a loan such a change moves. */
export interface LoanState {
  outstandingMinor: number;
  emiMinor: number;
  rateBp: number;
  status: string;
  /** The unpaid EMIs, whole rows. */
  unpaid: RowSnapshot['row'][];
}

const UNPAID = "loan_id = ? AND status IN ('pending', 'overdue') ORDER BY installment_number";

/** The loan as it stands, on the handle about to change it. */
export async function loanStateOn(tx: AppDb, loanId: string): Promise<LoanState> {
  const loan = await tx.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [loanId]);
  if (!loan) throw new Error('Loan not found');
  return {
    outstandingMinor: loan.outstanding_principal_minor,
    emiMinor: loan.emi_amount_minor,
    rateBp: loan.interest_rate_annual_bp,
    status: loan.status,
    unpaid: (await captureRows(tx, 'loan_payments', UNPAID, [loanId])).map((s) => s.row),
  };
}

/** Says whether a loan still is what a change left behind. By its figures, not row ids: an EMI paid and undone since is no change. */
function stateKey(state: LoanState): string {
  const sum = (column: string) => state.unpaid.reduce((total, row) => total + Number(row[column]), 0);
  return [
    state.outstandingMinor,
    state.emiMinor,
    state.rateBp,
    state.unpaid.length,
    state.unpaid[0]?.installment_number ?? 0,
    sum('interest_component_minor'),
    sum('principal_component_minor'),
  ].join('|');
}

/** Keeps `before` for Undo. Call it in the change's own transaction, after everything else is written. */
export async function recordLoanChangeOn(
  tx: AppDb,
  loanId: string,
  change: {
    kind: LoanChangeKind;
    date: string;
    before: LoanState;
    transactionIds?: string[];
    owedChangeMinor?: number;
  }
): Promise<string> {
  const id = newId();
  await tx.runAsync(
    `INSERT INTO loan_changes (id, loan_id, kind, date, transaction_ids, owed_change_minor, before_state, after_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      loanId,
      change.kind,
      change.date,
      JSON.stringify(change.transactionIds ?? []),
      change.owedChangeMinor ?? 0,
      JSON.stringify(change.before),
      stateKey(await loanStateOn(tx, loanId)),
    ]
  );
  return id;
}

interface LoanChangeRow {
  id: string;
  loan_id: string;
  kind: LoanChangeKind;
  date: string;
  transaction_ids: string;
  before_state: string;
  after_key: string;
}

export interface LastLoanChange {
  id: string;
  kind: LoanChangeKind;
  date: string;
  /** The prepayment's amount; null for a correction. */
  amountMinor: number | null;
  /** Why it can't be undone as things stand, or null when it can. */
  blockedReason: string | null;
}

/** Reads what was kept, or null when it is damaged (it travels through backups as text). */
function parseBefore(row: LoanChangeRow): LoanState | null {
  try {
    const state = JSON.parse(row.before_state) as LoanState;
    const whole = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;
    const good =
      whole(state.outstandingMinor) &&
      whole(state.emiMinor) &&
      Number.isFinite(state.rateBp) &&
      ['active', 'defaulted', 'closed'].includes(state.status) &&
      Array.isArray(state.unpaid) &&
      state.unpaid.every(
        (p) =>
          p.loan_id === row.loan_id &&
          (p.status === 'pending' || p.status === 'overdue') &&
          whole(p.principal_component_minor) &&
          whole(p.interest_component_minor)
      );
    return good ? state : null;
  } catch {
    return null;
  }
}

async function lastChangeOn(tx: AppDb, loanId: string): Promise<LoanChangeRow | null> {
  return tx.getFirstAsync<LoanChangeRow>(
    'SELECT * FROM loan_changes WHERE loan_id = ? ORDER BY rowid DESC LIMIT 1',
    [loanId]
  );
}

async function blockedReasonOn(tx: AppDb, change: LoanChangeRow): Promise<string | null> {
  const before = parseBefore(change);
  if (!before) return 'What this loan looked like before is damaged, so this can’t be undone.';
  const now = await loanStateOn(tx, change.loan_id);
  if (stateKey(now) === change.after_key) return null;
  const firstBefore = before.unpaid[0]?.installment_number;
  const paidSince =
    firstBefore == null
      ? null
      : await tx.getFirstAsync(
          "SELECT 1 FROM loan_payments WHERE loan_id = ? AND status = 'paid' AND installment_number >= ? LIMIT 1",
          [change.loan_id, firstBefore]
        );
  return paidSince
    ? 'EMIs were recorded after it. Undo those first, the latest one first.'
    : 'This loan has changed again since (its rate, or an earlier EMI), so it can’t be undone exactly.';
}

/** The latest prepayment or correction of a loan, for its Undo. Null when there is none, or none that was kept. */
export async function getLastLoanChange(loanId: string): Promise<LastLoanChange | null> {
  const db = await getDb();
  const change = await lastChangeOn(db, loanId);
  if (!change) return null;
  const ids = transactionIdsOf(change);
  const paid = ids.length
    ? await db.getFirstAsync<{ amount_minor: number }>(
        "SELECT amount_minor FROM transactions WHERE id = ? AND loan_tx_kind = 'prepayment'",
        [ids[0]]
      )
    : null;
  return {
    id: change.id,
    kind: change.kind,
    date: change.date,
    amountMinor: paid?.amount_minor ?? null,
    blockedReason: await blockedReasonOn(db, change),
  };
}

function transactionIdsOf(change: LoanChangeRow): string[] {
  try {
    const ids: unknown = JSON.parse(change.transaction_ids);
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

async function undoLoanChangeOn(tx: AppDb, loanId: string, changeId: string): Promise<void> {
  const change = await lastChangeOn(tx, loanId);
  if (!change || change.id !== changeId) throw new Error('This is no longer the latest change to this loan.');
  const blocked = await blockedReasonOn(tx, change);
  if (blocked) throw new Error(blocked);
  const before = parseBefore(change)!;
  await tx.runAsync("DELETE FROM loan_payments WHERE loan_id = ? AND status IN ('pending', 'overdue')", [
    loanId,
  ]);
  await restoreRows(
    tx,
    before.unpaid.map((row) => ({ table: 'loan_payments', row }))
  );
  await tx.runAsync(
    'UPDATE loans SET outstanding_principal_minor = ?, emi_amount_minor = ?, status = ? WHERE id = ?',
    [before.outstandingMinor, before.emiMinor, before.status, loanId]
  );
  // Only ever this loan's own prepayment entries, whatever the list says.
  for (const id of transactionIdsOf(change))
    await tx.runAsync(
      "DELETE FROM transactions WHERE id = ? AND loan_id = ? AND loan_tx_kind IN ('prepayment', 'prepayment_charge')",
      [id, loanId]
    );
  await tx.runAsync('DELETE FROM loan_changes WHERE id = ?', [changeId]);
}

/** Undoes the latest prepayment (its entry and its charge go too) or correction: the loan is exactly what it was. */
export async function undoLoanChange(loanId: string, changeId: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync((tx) => undoLoanChangeOn(tx, loanId, changeId));
  await rebuildNotificationsAfterCommit();
}

export interface LoanCorrectionInput {
  /** What the loan is called: the lender (or who you lent to). */
  counterparty: string;
  /** The EMI and what is still owed, as the bank says. */
  emiMinor: number;
  outstandingMinor: number;
}

type RebuiltSchedule = ReturnType<typeof recalculateAfterPrepayment>;

async function planCorrection(
  db: AppDb,
  loan: LoanRow,
  input: LoanCorrectionInput
): Promise<RebuiltSchedule> {
  const lastPaid = await db.getFirstAsync<{ n: number | null }>(
    "SELECT MAX(installment_number) AS n FROM loan_payments WHERE loan_id = ? AND status = 'paid'",
    [loan.id]
  );
  const from = (lastPaid?.n ?? 0) + 1;
  const last = await db.getFirstAsync<{ installment_number: number; outstanding_after_minor: number }>(
    `SELECT installment_number, outstanding_after_minor FROM loan_payments
     WHERE loan_id = ? AND status IN ('pending', 'overdue') ORDER BY installment_number DESC LIMIT 1`,
    [loan.id]
  );
  const anchor = await scheduleAnchor(db, loan.id, from, loan.start_date);
  return recalculateAfterPrepayment({
    loanId: loan.id,
    outstandingPrincipalMinor: input.outstandingMinor,
    annualRateBp: loan.interest_rate_annual_bp,
    emiAmountMinor: input.emiMinor,
    fromInstallmentNumber: from,
    fromDate: anchor.fromDate,
    anchorInstallmentNumber: anchor.anchorInstallmentNumber,
    // Owing no more and paying no less can't add an instalment: the last one absorbs the leftover rounding (as a
    // prepayment does).
    lastInstallmentNumber:
      last?.outstanding_after_minor === 0 &&
      input.outstandingMinor <= loan.outstanding_principal_minor &&
      input.emiMinor >= loan.emi_amount_minor
        ? last.installment_number
        : undefined,
  });
}

const clears = (schedule: RebuiltSchedule) =>
  schedule.length > 0 && schedule[schedule.length - 1].outstandingAfterMinor === 0;

/** What correcting the figures would leave: how many EMIs, and when the last is. Null when the EMI would never clear it. */
export async function previewLoanCorrection(
  loanId: string,
  input: Pick<LoanCorrectionInput, 'emiMinor' | 'outstandingMinor'>
): Promise<{ remainingCount: number; payoffDate: string } | null> {
  if (![input.emiMinor, input.outstandingMinor].every((n) => Number.isSafeInteger(n) && n > 0)) return null;
  const db = await getDb();
  const loan = await db.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [loanId]);
  if (!loan) return null;
  const schedule = await planCorrection(db, loan, { ...input, counterparty: loan.counterparty });
  return clears(schedule)
    ? { remainingCount: schedule.length, payoffDate: schedule[schedule.length - 1].dueDate }
    : null;
}

export interface LoanCorrection {
  loanId: string;
  previousName: string;
  /** Null when only the name changed. */
  changeId: string | null;
}

/**
 * Sets a loan's name, EMI and what is owed to what the bank says. New figures rebuild the unpaid EMIs only; paid ones
 * and their entries stay as they are, and nothing is recorded in any account.
 */
export async function correctLoan(
  loanId: string,
  input: LoanCorrectionInput,
  date: string = toLocalIsoDate(new Date())
): Promise<LoanCorrection> {
  assertValidIsoDate(date);
  const name = input.counterparty.trim();
  if (!name) throw new Error('Loan name is required');
  const good = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= MAX_AMOUNT_MINOR;
  const db = await getDb();
  let previousName = '';
  let changeId: string | null = null;
  await db.withTransactionAsync(async (tx) => {
    const loan = await tx.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [loanId]);
    if (!loan) throw new Error('Loan not found');
    previousName = loan.counterparty;
    await tx.runAsync('UPDATE loans SET counterparty = ? WHERE id = ?', [name, loanId]);
    if (
      input.emiMinor === loan.emi_amount_minor &&
      input.outstandingMinor === loan.outstanding_principal_minor
    )
      return;
    if (loan.status === 'closed') throw new Error('This loan is closed, so its figures can’t be changed.');
    if (!good(input.emiMinor)) throw new Error('Enter a valid EMI');
    if (!good(input.outstandingMinor))
      throw new Error('Enter what is still owed. To close the loan, record a prepayment of what is left.');
    const schedule = await planCorrection(tx, loan, input);
    if (!clears(schedule))
      throw new Error(
        `An EMI of ${formatMoney(input.emiMinor)} doesn’t cover the monthly interest on ${formatMoney(input.outstandingMinor)}, so this loan would never pay off. Check both figures.`
      );
    const before = await loanStateOn(tx, loanId);
    await tx.runAsync("DELETE FROM loan_payments WHERE loan_id = ? AND status IN ('pending', 'overdue')", [
      loanId,
    ]);
    for (const inst of schedule) {
      await tx.runAsync(
        `INSERT INTO loan_payments
          (id, loan_id, installment_number, due_date, emi_amount_minor,
           principal_component_minor, interest_component_minor, outstanding_after_minor, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          inst.id,
          inst.loanId,
          inst.installmentNumber,
          inst.dueDate,
          inst.emiAmountMinor,
          inst.principalComponentMinor,
          inst.interestComponentMinor,
          inst.outstandingAfterMinor,
        ]
      );
    }
    await tx.runAsync('UPDATE loans SET outstanding_principal_minor = ?, emi_amount_minor = ? WHERE id = ?', [
      input.outstandingMinor,
      input.emiMinor,
      loanId,
    ]);
    changeId = await recordLoanChangeOn(tx, loanId, {
      kind: 'correction',
      date,
      before,
      owedChangeMinor: input.outstandingMinor - loan.outstanding_principal_minor,
    });
  });
  await rebuildNotificationsAfterCommit();
  return { loanId, previousName, changeId };
}

/** Undoes `correctLoan` right after it: the figures and the name together. */
export async function undoLoanCorrection(correction: LoanCorrection): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    if (correction.changeId) await undoLoanChangeOn(tx, correction.loanId, correction.changeId);
    await tx.runAsync('UPDATE loans SET counterparty = ? WHERE id = ?', [
      correction.previousName,
      correction.loanId,
    ]);
  });
  await rebuildNotificationsAfterCommit();
}
