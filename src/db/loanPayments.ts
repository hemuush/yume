import { LoanPaymentRow, LoanRow } from './rows';
import { getDb } from './client';
import { assertDefaultCurrencyAccount } from './currencyInvariant';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { assertValidIsoDate, toLocalIsoDate } from '@/lib/date';
import { newId } from '@/lib/id';
import { assertSpendableAccount } from './ledger';
import { calculateEmi, recalculateAfterPrepayment } from '@/lib/loan';
import { formatMoney } from '@/lib/money';

import { scheduleAnchor } from './loanRows';
import { rebuildNotificationsAfterCommit } from './afterCommit';
import { rateProblem } from '@/lib/loanLimits';
import { dayMonthYear } from '@/lib/dateLabels';
import { plural } from '@/lib/plural';
import { loanStateOn, recordLoanChangeOn } from './loanChanges';
import type { AppDb } from './dbTypes';

/** Paying EMIs, rate changes and prepayments (re-exported from ./loans). */

/**
 * What the bank takes: a whole rupee. A loan saved with a paise EMI (before schedules were built in whole rupees) still
 * records the whole-rupee debit; the schedule keeps its own paise, so the loan balance is unchanged.
 */
function debitedAmount(emiMinor: number): number {
  const whole = Math.round(emiMinor / 100) * 100;
  return whole > 0 ? whole : emiMinor;
}

export interface InstallmentPaymentInput {
  accountId: string;
  categoryId: string;
  paidDate: string;
  /** A late fee the bank took with this EMI: its own expense, never part of the EMI or the balance. Borrowed loans only. */
  lateFee?: { amountMinor: number; categoryId: string };
}

/**
 * A prepayment or a new rate rebuilds every unpaid EMI, so one that was due before it and isn't recorded yet would be
 * rewritten as if the change had already happened. Those are recorded first.
 */
async function assertEarlierEmisRecorded(
  db: Awaited<ReturnType<typeof getDb>>,
  loanId: string,
  date: string
): Promise<void> {
  const today = toLocalIsoDate(new Date());
  const missing = await db.getFirstAsync<{ n: number; first: string | null }>(
    `SELECT COUNT(*) AS n, MIN(due_date) AS first FROM loan_payments
     WHERE loan_id = ? AND status IN ('pending', 'overdue') AND due_date < ?`,
    [loanId, date < today ? date : today]
  );
  if (missing?.n && missing.first) {
    throw new Error(
      missing.n === 1
        ? `Record the EMI due ${dayMonthYear(missing.first)} first. This would change what it was.`
        : `Record the ${plural(missing.n, 'EMI')} due since ${dayMonthYear(missing.first)} first. This would change what they were.`
    );
  }
}

/**
 * Marks an installment paid: creates the linked transaction (expense if borrowed, income if lent)
 * and reduces the loan's outstanding principal. The account is this payment's own; the loan keeps its usual one.
 */
export async function payInstallment(loanPaymentId: string, opts: InstallmentPaymentInput): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync((tx) => payInstallmentOn(tx, loanPaymentId, opts));
  await rebuildNotificationsAfterCommit();
}

/**
 * Records every EMI due up to `today` as paid on its own due date, oldest first, or none of them. Returns their ids
 * for undoInstallmentPayments.
 */
export async function payDueInstallments(
  loanId: string,
  opts: { accountId: string; categoryId: string; today?: string }
): Promise<string[]> {
  const today = opts.today ?? toLocalIsoDate(new Date());
  const db = await getDb();
  let ids: string[] = [];
  await db.withTransactionAsync(async (tx) => {
    const due = await tx.getAllAsync<{ id: string; due_date: string }>(
      `SELECT id, due_date FROM loan_payments
       WHERE loan_id = ? AND status IN ('pending', 'overdue') AND due_date <= ? ORDER BY installment_number`,
      [loanId, today]
    );
    if (!due.length) throw new Error('No EMI is due yet.');
    for (const row of due)
      await payInstallmentOn(tx, row.id, {
        accountId: opts.accountId,
        categoryId: opts.categoryId,
        paidDate: row.due_date,
      });
    ids = due.map((row) => row.id);
  });
  await rebuildNotificationsAfterCommit();
  return ids;
}

/**
 * Inserts inside the caller's transaction (not via createTransaction), so a mid-write failure can't leave an expense
 * recorded against a stale schedule.
 */
async function payInstallmentOn(
  tx: AppDb,
  loanPaymentId: string,
  opts: InstallmentPaymentInput
): Promise<void> {
  assertValidIsoDate(opts.paidDate);
  const fee = opts.lateFee;
  if (
    fee &&
    (!Number.isSafeInteger(fee.amountMinor) || fee.amountMinor <= 0 || fee.amountMinor > MAX_AMOUNT_MINOR)
  )
    throw new Error('Enter a valid late fee, or leave it blank');
  const txId = newId();
  const current = await tx.getFirstAsync<LoanPaymentRow>('SELECT * FROM loan_payments WHERE id = ?', [
    loanPaymentId,
  ]);
  if (!current) throw new Error('Loan payment not found');
  if (current.status === 'paid') throw new Error('This EMI has already been paid');
  const loan = await tx.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [current.loan_id]);
  if (!loan) throw new Error('Loan not found');
  const type = loan.direction === 'borrowed' ? 'expense' : 'income';
  await assertSpendableAccount(type, opts.accountId, tx);
  await assertDefaultCurrencyAccount(tx, opts.accountId, 'Loans');
  const earlier = await tx.getFirstAsync<{ id: string }>(
    "SELECT id FROM loan_payments WHERE loan_id = ? AND status IN ('pending', 'overdue') AND installment_number < ? LIMIT 1",
    [current.loan_id, current.installment_number]
  );
  if (earlier) throw new Error('Pay the earlier EMIs first');
  await tx.runAsync(
    `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      txId,
      type,
      opts.accountId,
      opts.categoryId,
      debitedAmount(current.emi_amount_minor),
      opts.paidDate,
      `EMI #${current.installment_number} — ${loan.counterparty}`,
    ]
  );
  await tx.runAsync(
    `UPDATE loan_payments SET status = 'paid', paid_date = ?, transaction_id = ? WHERE id = ?`,
    [opts.paidDate, txId, loanPaymentId]
  );
  await tx.runAsync(`UPDATE loans SET outstanding_principal_minor = ? WHERE id = ?`, [
    current.outstanding_after_minor,
    current.loan_id,
  ]);
  if (current.outstanding_after_minor === 0) {
    await tx.runAsync(`UPDATE loans SET status = 'closed' WHERE id = ?`, [current.loan_id]);
  }
  if (fee) {
    if (loan.direction !== 'borrowed') throw new Error('A late fee is for an EMI you pay.');
    // loan_payment_id ties it to this EMI, so undoing the EMI takes its fee back too.
    await tx.runAsync(
      `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date, note, loan_id, loan_tx_kind, loan_payment_id)
       VALUES (?, 'expense', ?, ?, ?, ?, ?, ?, 'fee', ?)`,
      [
        newId(),
        opts.accountId,
        fee.categoryId,
        fee.amountMinor,
        opts.paidDate,
        `Late fee, EMI #${current.installment_number} — ${loan.counterparty}`,
        loan.id,
        loanPaymentId,
      ]
    );
  }
}

/**
 * Records a floating-rate change. `keepEmi` (default): EMI fixed, schedule regenerated, tenure shifts.
 * `keepTenure`: EMI recomputed to finish in the same remaining installments, payoff date never moves.
 * The new rate starts with the first unpaid EMI due on or after the effective date; recorded ones never change.
 */
export async function applyRateChange(
  loanId: string,
  opts: { newAnnualRateBp: number; effectiveDate: string; mode?: 'keepEmi' | 'keepTenure' }
): Promise<void> {
  if (!Number.isFinite(opts.newAnnualRateBp) || opts.newAnnualRateBp < 0) {
    throw new Error('New interest rate must be a valid, non-negative number');
  }
  const limitProblem = rateProblem(opts.newAnnualRateBp);
  if (limitProblem) throw new Error(limitProblem);
  if (!opts.effectiveDate) {
    throw new Error('Enter the date this rate change actually took effect');
  }
  assertValidIsoDate(opts.effectiveDate);
  const mode = opts.mode ?? 'keepEmi';
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    // Read, checked and written on one handle: a double-tap's second call (queued behind the first) must
    // plan from the schedule the first one left, not the one both read before either committed.
    const loan = await tx.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [loanId]);
    if (!loan) throw new Error('Loan not found');
    if (loan.rate_type !== 'floating') {
      throw new Error('Only floating-rate loans can have their rate updated');
    }
    if (opts.effectiveDate < loan.start_date) {
      throw new Error('The effective date can’t be before the loan itself started.');
    }

    const paidInstallments = await tx.getAllAsync<LoanPaymentRow>(
      `SELECT * FROM loan_payments WHERE loan_id = ? AND status = 'paid' ORDER BY installment_number DESC LIMIT 1`,
      [loanId]
    );
    await assertEarlierEmisRecorded(tx, loanId, opts.effectiveDate);
    // Unpaid EMIs due before the change (a date still to come) keep the rate they were worked out at.
    const kept = await tx.getFirstAsync<{ installment_number: number; outstanding_after_minor: number }>(
      `SELECT installment_number, outstanding_after_minor FROM loan_payments
       WHERE loan_id = ? AND status IN ('pending', 'overdue') AND due_date < ?
       ORDER BY installment_number DESC LIMIT 1`,
      [loanId, opts.effectiveDate]
    );
    if (kept?.outstanding_after_minor === 0) {
      throw new Error('This loan ends before that date, so the new rate would change nothing.');
    }
    const startingBalance = kept?.outstanding_after_minor ?? loan.outstanding_principal_minor;
    const lastFixed = kept ?? paidInstallments[0];
    const nextInstallmentNumber = lastFixed ? lastFixed.installment_number + 1 : 1;
    // Anchored to the loan's original due dates, not the date of this change, so future due-days
    // don't drift to whatever day the rate was updated. See scheduleAnchor.
    const anchor = await scheduleAnchor(tx, loanId, nextInstallmentNumber, opts.effectiveDate);

    // The EMI to amortize against: the old EMI in keepEmi mode, or one solved to close out in exactly the
    // remaining installments in keepTenure mode. "Remaining" is what's on the schedule now, not the original
    // tenure: a prepayment or earlier change may have moved the payoff, and keepTenure keeps today's.
    const pendingRows = await tx.getFirstAsync<{ n: number; last: number | null; left: number | null }>(
      `SELECT COUNT(*) AS n, MAX(installment_number) AS last, MIN(outstanding_after_minor) AS left
       FROM loan_payments WHERE loan_id = ? AND status IN ('pending', 'overdue') AND installment_number >= ?`,
      [loanId, nextInstallmentNumber]
    );
    const remainingMonths = pendingRows?.n ?? 0;
    const lastPendingInstallment = pendingRows?.last ?? nextInstallmentNumber + remainingMonths - 1;
    if (mode === 'keepTenure' && remainingMonths <= 0) {
      throw new Error('This loan has no EMIs left to recalculate.');
    }
    const emiForSchedule =
      mode === 'keepTenure'
        ? calculateEmi(startingBalance, opts.newAnnualRateBp, remainingMonths)
        : loan.emi_amount_minor;

    const newSchedule =
      startingBalance > 0
        ? recalculateAfterPrepayment({
            loanId,
            outstandingPrincipalMinor: startingBalance,
            annualRateBp: opts.newAnnualRateBp,
            emiAmountMinor: emiForSchedule,
            fromInstallmentNumber: nextInstallmentNumber,
            fromDate: anchor.fromDate,
            anchorInstallmentNumber: anchor.anchorInstallmentNumber,
            // keepTenure promises a fixed payoff date, and a rate that did not rise can't add an instalment to the
            // same EMI: the last one absorbs the leftover rounding instead of spilling into an extra one of a few
            // rupees. A schedule that stops before the loan is cleared sets no such limit.
            lastInstallmentNumber:
              mode === 'keepTenure' ||
              (pendingRows?.left === 0 && opts.newAnnualRateBp <= loan.interest_rate_annual_bp)
                ? lastPendingInstallment
                : undefined,
          })
        : [];

    // An EMI below accruing interest can never amortize; recalculateAfterPrepayment stops silently,
    // leaving the loan active with no schedule. keepTenure solves for its EMI, but a balance under a rupee
    // rounds that EMI to nothing, so both modes are checked.
    const stillOwesAfterSchedule = newSchedule.length
      ? newSchedule[newSchedule.length - 1].outstandingAfterMinor
      : startingBalance;
    if (mode === 'keepEmi' && stillOwesAfterSchedule > 0) {
      throw new Error(
        `At ${(opts.newAnnualRateBp / 100).toFixed(2)}% p.a., the current EMI of ${formatMoney(loan.emi_amount_minor)} doesn’t cover the monthly interest, so this loan would never pay off. Increase the EMI (via a new loan entry) or choose a lower rate.`
      );
    }

    if (stillOwesAfterSchedule > 0) {
      throw new Error(
        `At ${(opts.newAnnualRateBp / 100).toFixed(2)}% p.a., the remaining EMIs can’t be worked out to clear this loan, so nothing was changed. Check the rate, or keep the current EMI instead.`
      );
    }

    await tx.runAsync(
      `DELETE FROM loan_payments
       WHERE loan_id = ? AND status IN ('pending', 'overdue') AND installment_number >= ?`,
      [loanId, nextInstallmentNumber]
    );
    for (const inst of newSchedule) {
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
    const newEmiAmount = mode === 'keepTenure' ? emiForSchedule : loan.emi_amount_minor;
    await tx.runAsync(`UPDATE loans SET interest_rate_annual_bp = ?, emi_amount_minor = ? WHERE id = ?`, [
      opts.newAnnualRateBp,
      newEmiAmount,
      loanId,
    ]);
    // Kept so the old rate and change date survive interest_rate_annual_bp being overwritten above.
    await tx.runAsync(
      `INSERT INTO loan_rate_changes
        (id, loan_id, old_rate_annual_bp, new_rate_annual_bp, effective_date, mode, old_emi_amount_minor, new_emi_amount_minor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        loanId,
        loan.interest_rate_annual_bp,
        opts.newAnnualRateBp,
        opts.effectiveDate,
        mode,
        loan.emi_amount_minor,
        newEmiAmount,
      ]
    );
  });
  await rebuildNotificationsAfterCommit();
}

/**
 * Reverses payInstallment: deletes its transaction, sets it back to 'pending', restores principal. Only the
 * latest paid installment may be undone, since later interest was computed on a lower balance.
 */
export async function undoInstallmentPayment(loanPaymentId: string): Promise<void> {
  await undoInstallmentPayments([loanPaymentId]);
}

/** Undoes several EMIs together, latest first (`ids` are oldest first, as payDueInstallments returns them). */
export async function undoInstallmentPayments(ids: string[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    for (const id of [...ids].reverse()) await undoInstallmentPaymentOn(tx, id);
  });
  await rebuildNotificationsAfterCommit();
}

async function undoInstallmentPaymentOn(tx: AppDb, loanPaymentId: string): Promise<void> {
  // Checked on the transaction's own handle: a double-tap's second call, queued behind the first, must find
  // the installment already pending and stop here, not restore the balance twice.
  const current = await tx.getFirstAsync<LoanPaymentRow>('SELECT * FROM loan_payments WHERE id = ?', [
    loanPaymentId,
  ]);
  if (!current) throw new Error('Loan payment not found');
  if (current.status !== 'paid') throw new Error('This EMI has not been paid');
  const laterPaid = await tx.getFirstAsync<{ id: string }>(
    `SELECT id FROM loan_payments WHERE loan_id = ? AND status = 'paid' AND installment_number > ?`,
    [current.loan_id, current.installment_number]
  );
  if (laterPaid) {
    throw new Error('Undo the most recently paid EMI first. Earlier ones can’t be undone out of order.');
  }
  const loanNow = await tx.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [current.loan_id]);
  if (!loanNow) throw new Error('Loan not found');
  // Undoing a payment puts its principal back on what's owed now. Not this row's own "balance before": a
  // prepayment made after this EMI has lowered the balance since, and that prepayment still stands.
  const restoredOutstanding = loanNow.outstanding_principal_minor + current.principal_component_minor;
  // The balance moved since this EMI (a prepayment): the pending schedule was rebuilt from the lower
  // balance, so it's rebuilt again from this installment on, against the restored balance.
  const balanceMovedSince = loanNow.outstanding_principal_minor !== current.outstanding_after_minor;
  if (current.transaction_id) {
    await tx.runAsync('DELETE FROM transactions WHERE id = ?', [current.transaction_id]);
  }
  // Its late fee, if it had one.
  await tx.runAsync("DELETE FROM transactions WHERE loan_payment_id = ? AND loan_tx_kind = 'fee'", [
    loanPaymentId,
  ]);
  if (balanceMovedSince) {
    const anchor = await scheduleAnchor(tx, current.loan_id, current.installment_number, current.due_date);
    const plan = {
      loanId: current.loan_id,
      outstandingPrincipalMinor: restoredOutstanding,
      annualRateBp: loanNow.interest_rate_annual_bp,
      emiAmountMinor: loanNow.emi_amount_minor,
      fromInstallmentNumber: current.installment_number,
      fromDate: anchor.fromDate,
      anchorInstallmentNumber: anchor.anchorInstallmentNumber,
    };
    let newSchedule = recalculateAfterPrepayment(plan);
    // With this EMI back in front, the ones after it start from no more than they do now, so they need no instalment
    // past the last one there is: it absorbs the leftover rounding (see applyRateChange).
    const last = await tx.getFirstAsync<{ installment_number: number; outstanding_after_minor: number }>(
      `SELECT installment_number, outstanding_after_minor FROM loan_payments
       WHERE loan_id = ? AND status IN ('pending', 'overdue') ORDER BY installment_number DESC LIMIT 1`,
      [current.loan_id]
    );
    if (
      last?.outstanding_after_minor === 0 &&
      newSchedule.length > 0 &&
      newSchedule[0].outstandingAfterMinor <= loanNow.outstanding_principal_minor
    ) {
      newSchedule = recalculateAfterPrepayment({ ...plan, lastInstallmentNumber: last.installment_number });
    }
    // The EMI may no longer cover interest on the restored (higher) balance: refuse rather than delete the row and
    // leave an active loan with no schedule.
    if (!newSchedule.length || newSchedule[newSchedule.length - 1].outstandingAfterMinor !== 0) {
      throw new Error(
        'This payment can’t be undone. It would bring back a balance whose interest is more than the EMI.'
      );
    }
    await tx.runAsync(
      `DELETE FROM loan_payments WHERE loan_id = ? AND (status IN ('pending', 'overdue') OR id = ?)`,
      [current.loan_id, loanPaymentId]
    );
    for (const inst of newSchedule) {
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
  } else {
    await tx.runAsync(
      `UPDATE loan_payments SET status = 'pending', paid_date = NULL, transaction_id = NULL WHERE id = ?`,
      [loanPaymentId]
    );
  }
  await tx.runAsync(`UPDATE loans SET outstanding_principal_minor = ?, status = 'active' WHERE id = ?`, [
    restoredOutstanding,
    current.loan_id,
  ]);
}

export interface PrepaymentSummary {
  interestSavedMinor: number;
  /** Remaining installments shaved off — `oldRemainingCount - newRemainingCount`. */
  monthsShaved: number;
  /** Installments still pending before this prepayment was applied. */
  oldRemainingCount: number;
  /** Installments still pending after — 0 means this prepayment closed the loan outright. */
  newRemainingCount: number;
  oldPayoffDate: string;
  newPayoffDate: string;
}

/**
 * Everything a prepayment would do, computed without writing: new balance, regenerated schedule, comparison.
 * applyPrepayment writes this exact plan, so the preview can never differ from the result.
 */
async function planPrepayment(
  db: Awaited<ReturnType<typeof getDb>>,
  loan: {
    id: string;
    outstanding_principal_minor: number;
    interest_rate_annual_bp: number;
    emi_amount_minor: number;
  },
  amountMinor: number,
  date: string
): Promise<{
  newOutstanding: number;
  newSchedule: ReturnType<typeof recalculateAfterPrepayment>;
  summary: PrepaymentSummary;
  /** The existing EMI can't cover the interest on what's left — the loan would never close. */
  neverPaysOff: boolean;
}> {
  const loanId = loan.id;
  const paidInstallments = await db.getAllAsync<LoanPaymentRow>(
    `SELECT * FROM loan_payments WHERE loan_id = ? AND status = 'paid' ORDER BY installment_number DESC LIMIT 1`,
    [loanId]
  );
  const nextInstallmentNumber = paidInstallments.length ? paidInstallments[0].installment_number + 1 : 1;
  // Anchored to the original due dates, not the prepayment date (see applyRateChange), or paying extra
  // on the 20th drags every future due-day there and can clear the next "overdue" flag.
  const anchor = await scheduleAnchor(db, loanId, nextInstallmentNumber, date);

  // The "before" half of the interest-saved/months-shaved comparison — read
  // before any pending rows are replaced.
  const oldPending = await db.getAllAsync<{
    interest_component_minor: number;
    due_date: string;
    installment_number: number;
    outstanding_after_minor: number;
  }>(
    `SELECT interest_component_minor, due_date, installment_number, outstanding_after_minor FROM loan_payments WHERE loan_id = ? AND status IN ('pending', 'overdue') ORDER BY installment_number ASC`,
    [loanId]
  );

  const oldLast = oldPending.at(-1);
  const newOutstanding = Math.max(0, loan.outstanding_principal_minor - amountMinor);

  const newSchedule =
    newOutstanding > 0
      ? recalculateAfterPrepayment({
          loanId,
          outstandingPrincipalMinor: newOutstanding,
          annualRateBp: loan.interest_rate_annual_bp,
          emiAmountMinor: loan.emi_amount_minor,
          fromInstallmentNumber: nextInstallmentNumber,
          fromDate: anchor.fromDate,
          anchorInstallmentNumber: anchor.anchorInstallmentNumber,
          // Paying extra never makes a loan longer: the last instalment absorbs the leftover rounding (see
          // applyRateChange).
          lastInstallmentNumber:
            oldLast?.outstanding_after_minor === 0 ? oldLast.installment_number : undefined,
        })
      : [];

  const stillOwesAfterSchedule = newSchedule.length
    ? newSchedule[newSchedule.length - 1].outstandingAfterMinor
    : newOutstanding;

  const oldTotalInterestMinor = oldPending.reduce((sum, p) => sum + p.interest_component_minor, 0);
  const newTotalInterestMinor = newSchedule.reduce((sum, p) => sum + p.interestComponentMinor, 0);
  const summary: PrepaymentSummary = {
    // Clamped: the two schedules differ enough (EMI rounding drift) that the new total could exceed the old
    // by a paisa; a "you saved" figure must never read negative.
    interestSavedMinor: Math.max(0, oldTotalInterestMinor - newTotalInterestMinor),
    monthsShaved: Math.max(0, oldPending.length - newSchedule.length),
    oldRemainingCount: oldPending.length,
    newRemainingCount: newSchedule.length,
    oldPayoffDate: oldPending.length ? oldPending[oldPending.length - 1].due_date : date,
    newPayoffDate: newSchedule.length ? newSchedule[newSchedule.length - 1].dueDate : date,
  };
  return { newOutstanding, newSchedule, summary, neverPaysOff: stillOwesAfterSchedule > 0 };
}

/**
 * What a prepayment would save, read-only (same plan as applyPrepayment). Null if the amount can't apply
 * (not positive or more than owed); `neverPaysOff` is the case applyPrepayment refuses.
 */
export async function previewPrepayment(
  loanId: string,
  amountMinor: number,
  date: string
): Promise<(PrepaymentSummary & { neverPaysOff: boolean }) | null> {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return null;
  const db = await getDb();
  const loan = await db.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [loanId]);
  if (!loan || amountMinor > loan.outstanding_principal_minor) return null;
  const { summary, neverPaysOff } = await planPrepayment(db, loan, amountMinor, date);
  return { ...summary, neverPaysOff };
}

/**
 * Applies a lump-sum prepayment: cuts principal, regenerates the schedule (EMI fixed, tenure shrinks).
 * `chargeAmountMinor`: caller-supplied charge (RBI bars it on floating loans), its own entry, not principal:
 * an expense when you borrowed, income when you lent. The latest one can be undone (undoLoanChange).
 */
export async function applyPrepayment(
  loanId: string,
  opts: {
    amountMinor: number;
    accountId: string;
    categoryId: string;
    date: string;
    chargeAmountMinor?: number;
  }
): Promise<PrepaymentSummary> {
  assertValidIsoDate(opts.date);
  if (!Number.isSafeInteger(opts.amountMinor) || opts.amountMinor <= 0) {
    throw new Error('Prepayment amount must be a valid positive number');
  }
  if (
    opts.chargeAmountMinor != null &&
    (!Number.isSafeInteger(opts.chargeAmountMinor) || opts.chargeAmountMinor < 0)
  ) {
    throw new Error('Prepayment charge must be a valid, non-negative number');
  }
  const db = await getDb();

  const txId = newId();
  const chargeTxId = newId();
  const chargeAmountMinor = opts.chargeAmountMinor ?? 0;
  let summary!: PrepaymentSummary;
  await db.withTransactionAsync(async (tx) => {
    const loan = await tx.getFirstAsync<LoanRow>('SELECT * FROM loans WHERE id = ?', [loanId]);
    if (!loan) throw new Error('Loan not found');
    const type = loan.direction === 'borrowed' ? 'expense' : 'income';
    await assertSpendableAccount(type, opts.accountId, tx);
    await assertDefaultCurrencyAccount(tx, opts.accountId, 'Loans');
    if (opts.amountMinor > loan.outstanding_principal_minor) {
      throw new Error('Prepayment can’t exceed the outstanding balance');
    }
    // A backdated prepayment can't predate the loan; today's always goes, whatever the loan's start.
    if (opts.date < loan.start_date && opts.date < toLocalIsoDate(new Date())) {
      throw new Error('The prepayment date can’t be before the loan itself started.');
    }
    await assertEarlierEmisRecorded(tx, loanId, opts.date);
    const plan = await planPrepayment(tx, loan, opts.amountMinor, opts.date);
    const { newOutstanding, newSchedule } = plan;
    summary = plan.summary;
    // Same guard as applyRateChange: if the EMI can't cover interest after this prepayment the schedule is
    // silently truncated, leaving the loan active with no installments to close it.
    if (plan.neverPaysOff) {
      throw new Error(
        `The current EMI of ${formatMoney(loan.emi_amount_minor)} doesn’t cover the interest on the remaining balance after this prepayment, so this loan would never pay off. Try a larger prepayment amount.`
      );
    }
    // Kept with the prepayment, so undoing it puts back exactly this.
    const before = await loanStateOn(tx, loanId);
    await tx.runAsync(
      `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date, note, loan_id, loan_tx_kind)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'prepayment')`,
      [
        txId,
        type,
        opts.accountId,
        opts.categoryId,
        opts.amountMinor,
        opts.date,
        `Prepayment — ${loan.counterparty}`,
        loanId,
      ]
    );
    if (chargeAmountMinor > 0) {
      // Its own entry, apart from the principal, never touching the schedule: what you pay when you borrowed,
      // what the borrower pays you when you lent. (The note keeps its "Prepayment charge —" prefix, which
      // BACKFILL_LOAN_TX_KIND_SQL reads.)
      await tx.runAsync(
        `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date, note, loan_id, loan_tx_kind)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'prepayment_charge')`,
        [
          chargeTxId,
          type,
          opts.accountId,
          opts.categoryId,
          chargeAmountMinor,
          opts.date,
          `Prepayment charge — ${loan.counterparty}`,
          loanId,
        ]
      );
    }
    await tx.runAsync(`DELETE FROM loan_payments WHERE loan_id = ? AND status IN ('pending', 'overdue')`, [
      loanId,
    ]);
    for (const inst of newSchedule) {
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
    await tx.runAsync(`UPDATE loans SET outstanding_principal_minor = ? WHERE id = ?`, [
      newOutstanding,
      loanId,
    ]);
    if (newOutstanding === 0) {
      await tx.runAsync(`UPDATE loans SET status = 'closed' WHERE id = ?`, [loanId]);
    }
    await recordLoanChangeOn(tx, loanId, {
      kind: 'prepayment',
      date: opts.date,
      before,
      transactionIds: chargeAmountMinor > 0 ? [txId, chargeTxId] : [txId],
    });
  });
  await rebuildNotificationsAfterCommit();

  return summary;
}
