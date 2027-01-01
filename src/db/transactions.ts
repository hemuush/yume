import { rebuildAttentionNotificationsAfterCommit, rebuildNotificationsAfterCommit } from './afterCommit';
import { assertDefaultCurrencyAccount } from './currencyInvariant';
import { found } from './found';
import { TransactionRow } from './rows';
import { getDb, AppDb } from './client';
import { newId } from '@/lib/id';
import { captureRow, restoreRow, RowSnapshot } from './undoSnapshot';
import { Transaction, TransactionType, PaymentMode } from '@/types';
import { toLocalIsoDate } from '@/lib/date';

import { settleOccurrenceOn } from './dueRule';
import { followPurchaseEditOn, restoreExpectedOn, type ExpectedChange } from './refundPurchase';
import { recordHoldingLeftOn } from './valuations';
import { holdRunOn, releaseRunOn } from './keepDue';
import {
  queueSpendAlerts,
  rearmAfterDelete,
  rearmBudgetAlerts,
  recheckAfterUndo,
  recheckSpendAlerts,
} from './spendAlerts';
import { keepDeletedEntry, forgetDeletedEntry, assertRestorableEntry } from './recentlyDeleted';
import { rowToTransaction } from './transactionRow';
import { assertValidTransactionInput, type CreateTransactionInput } from './transactionRules';

/** Entries: create, update, links and delete (re-exported from ./ledger). Their rules, the row mapping and the reads live in
 * their own files and are exported from here too. */
export * from './transactionRow';
export * from './transactionRules';
export * from './transactionQueries';

/**
 * The raw INSERT behind createTransaction, on the outer db or a `tx` inside withTransactionAsync
 * (createTransaction would deadlock there). Does no validation: run assertValidTransactionInput first.
 */
export async function insertTransactionRow(db: AppDb, input: CreateTransactionInput): Promise<string> {
  const id = newId();
  await db.runAsync(
    `INSERT INTO transactions
      (id, type, account_id, to_account_id, category_id, amount_minor, date, note, payment_mode, loan_payment_id, split_id, is_refund, rule_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.type,
      input.accountId,
      input.toAccountId ?? null,
      input.categoryId ?? null,
      input.amountMinor,
      input.date,
      (input.note ?? '').trim(),
      input.paymentMode ?? null,
      input.loanPaymentId ?? null,
      input.splitId ?? null,
      input.isRefund ? 1 : 0,
      input.settles?.ruleId ?? input.ruleId ?? null,
    ]
  );
  return id;
}

/**
 * Post-write notifications (queueSpendAlerts): a current-month expense may queue an alert (which rebuilds
 * notifications); anything else dated today still rebuilds (evening nudge skips a logged day), and so does money in or moved,
 * or spent on a card, on any day. Never throws.
 */
export async function checkOverspendForNewTransaction(input: CreateTransactionInput): Promise<void> {
  try {
    // The spending-jump check compares this month to last month, so a backdated entry (January logged in
    // September) would compare the wrong month and could pop a bogus alert.
    const today = toLocalIsoDate(new Date());
    const isCurrentMonth = input.date.slice(0, 7) === today.slice(0, 7);
    if (input.type === 'expense' && input.categoryId && isCurrentMonth) {
      await queueSpendAlerts(input.categoryId).catch(() => {});
    } else if (input.date === today || input.type !== 'expense' || (await isCreditCard(input.accountId))) {
      // Money moved on any date can pay a card bill, and an earlier spend on the card can add to it.
      void rebuildNotificationsAfterCommit();
    }
  } catch (e) {
    // The entry is already committed: a notification hiccup must never be reported as a failed save (or, for a
    // recurring rule, deactivate it).
    console.warn('Post-save notification check failed:', e);
  }
}

async function isCreditCard(accountId: string): Promise<boolean> {
  const db = await getDb();
  return !!(await db.getFirstAsync("SELECT 1 FROM accounts WHERE id = ? AND type = 'credit_card'", [
    accountId,
  ]));
}

export async function createTransaction(input: CreateTransactionInput): Promise<Transaction> {
  const db = await getDb();
  let created: Transaction | null = null;
  // A failed result read must roll back the INSERT, otherwise retrying a rejected save duplicates it.
  await db.withTransactionAsync(async (tx) => {
    await assertValidTransactionInput(input, tx);
    const id = await insertTransactionRow(tx, input);
    const row = await tx.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
    created = rowToTransaction(found(row, 'entry'));
    if (input.settles) await settleOccurrenceOn(tx, input.settles, input.amountMinor);
    for (const left of input.holdingsLeft ?? []) await recordHoldingLeftOn(tx, left);
    await input.afterWrite?.(tx);
  });
  const result = found<Transaction>(created, 'entry');
  await checkOverspendForNewTransaction(input);
  if (input.settles) await rebuildAttentionNotificationsAfterCommit('recurringAlerts');
  return result;
}

interface UpdateTransactionInput {
  type: TransactionType;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  amountMinor: number;
  date: string;
  note?: string;
  paymentMode?: PaymentMode | null;
  /** Money back for a purchase. Omitted keeps what the entry was; a non-income type is never a refund. */
  isRefund?: boolean;
}

/** Checks links on the same handle that will edit/delete, so a stale screen cannot sever a ledger pair. */
export async function assertEditableTransactionOn(
  db: AppDb,
  id: string,
  allowSplit = false,
  /** An edit of a purchase with a tracked refund, which followPurchaseEditOn then checks and carries over. */
  allowRefunded = false
): Promise<TransactionRow> {
  const row = found(
    await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]),
    'entry'
  );
  const link = await transactionLinkOn(db, id);
  if (link && !(allowRefunded && link.kind === 'refund-expected')) {
    throw new Error(
      'This entry is linked to a loan or a person, or is a tracked refund. Open its details and undo it from there.'
    );
  }
  if (row.split_id && !allowSplit) throw new Error('This is part of a split. Edit the whole split instead.');
  return row;
}

/** The expected refund an edit brought down with the price, by the saved entry that edit returned, for its Undo. */
const loweredRefunds = new WeakMap<Transaction, ExpectedChange>();

export async function updateTransaction(id: string, input: UpdateTransactionInput): Promise<Transaction> {
  const db = await getDb();
  let updated: Transaction | null = null;
  let before: TransactionRow | null = null;
  let after: TransactionRow | null = null;
  let lowered: ExpectedChange | null = null;
  await db.withTransactionAsync(async (tx) => {
    const current = await assertEditableTransactionOn(tx, id, false, true);
    if (
      (input.type !== 'expense' || input.accountId !== current.account_id) &&
      (await tx.getFirstAsync('SELECT 1 FROM wishlist_items WHERE purchase_id=?', [id]))
    ) {
      if (input.type !== 'expense')
        throw new Error('Unlink this expense from the wishlist before changing its type.');
      await assertDefaultCurrencyAccount(tx, input.accountId, 'Wishlist purchases');
    }
    const isRefund = input.type === 'income' && (input.isRefund ?? !!current.is_refund);
    await assertValidTransactionInput({ ...input, isRefund }, tx);
    lowered = await followPurchaseEditOn(tx, current, { ...input, note: (input.note ?? '').trim() });
    // Omitted mode stays as-is; changing type clears fields from the old kind.
    const keepPaymentMode = input.paymentMode === undefined;
    await tx.runAsync(
      `UPDATE transactions SET type = ?, account_id = ?, to_account_id = ?, category_id = ?, amount_minor = ?, date = ?, note = ?, is_refund = ?, day_rank = CASE WHEN date = ? THEN day_rank END${keepPaymentMode ? '' : ', payment_mode = ?'} WHERE id = ?`,
      [
        input.type,
        input.accountId,
        input.type === 'transfer' ? (input.toAccountId ?? null) : null,
        input.type === 'transfer' ? null : (input.categoryId ?? null),
        input.amountMinor,
        input.date,
        (input.note ?? '').trim(),
        isRefund ? 1 : 0,
        input.date,
        ...(keepPaymentMode ? [] : [input.paymentMode ?? null]),
        id,
      ]
    );
    const row = await tx.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
    updated = rowToTransaction(found(row, 'entry'));
    before = current;
    after = row;
  });
  await checkAfterEdit(before, after);
  const saved = found<Transaction>(updated, 'entry');
  if (lowered) loweredRefunds.set(saved, lowered);
  return saved;
}

/** Budget and spending-jump checks after an edit that changed what was spent; a new note or account only rebuilds. */
async function checkAfterEdit(before: TransactionRow | null, after: TransactionRow | null): Promise<void> {
  if (
    !before ||
    !after ||
    (['type', 'category_id', 'amount_minor', 'date', 'is_refund'] as const).every(
      (column) => before[column] === after[column]
    )
  )
    return rebuildNotificationsAfterCommit();
  await rearmBudgetAlerts([before, after]);
  await recheckSpendAlerts([after]);
}

/**
 * Undoes `updateTransaction`: the entry gets back every field the edit form can change, its place in the day included.
 * Refused once the entry is no longer what that save left (edited or linked again since), or is gone.
 */
export async function undoTransactionEdit(before: Transaction, saved: Transaction): Promise<void> {
  const db = await getDb();
  let was: TransactionRow | null = null;
  let back: TransactionRow | null = null;
  await db.withTransactionAsync(async (tx) => {
    const current = await assertEditableTransactionOn(tx, saved.id, false, true);
    const now = rowToTransaction(current);
    const fields = ['type', 'accountId', 'toAccountId', 'categoryId', 'amountMinor', 'date', 'note'] as const;
    if (
      fields.some((key) => now[key] !== saved[key]) ||
      !!now.isRefund !== !!saved.isRefund ||
      now.paymentMode !== saved.paymentMode
    )
      throw new Error('This entry has changed again since.');
    // A purchase with a refund: the refund's category and label go back with it, and what was expected of it.
    await followPurchaseEditOn(tx, current, { ...before, note: before.note ?? '' });
    const lowered = loweredRefunds.get(saved);
    if (lowered) await restoreExpectedOn(tx, lowered);
    await tx.runAsync(
      'UPDATE transactions SET type = ?, account_id = ?, to_account_id = ?, category_id = ?, amount_minor = ?, date = ?, note = ?, is_refund = ?, payment_mode = ?, day_rank = ? WHERE id = ?',
      [
        before.type,
        before.accountId,
        before.toAccountId ?? null,
        before.categoryId ?? null,
        before.amountMinor,
        before.date,
        before.note,
        before.isRefund ? 1 : 0,
        before.paymentMode ?? null,
        before.dayRank ?? null,
        saved.id,
      ]
    );
    was = current;
    back = await tx.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [saved.id]);
  });
  await checkAfterEdit(was, back);
}

/**
 * Saves a hand-arranged day: `orderedIds` are that day's entries top to bottom.
 * Only rows really dated `date` are touched, so a stale id can't rank another day.
 */
export async function setDayOrder(date: string, orderedIds: string[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await tx.runAsync('UPDATE transactions SET day_rank = ? WHERE id = ? AND date = ?', [
        i,
        orderedIds[i],
        date,
      ]);
    }
  });
}

export type TransactionLink =
  | { kind: 'loan'; loanPaymentId: string } // an EMI payment — undoInstallmentPayment reverses it
  | { kind: 'person' } // a Friends & Family entry — undoPersonTransaction reverses it
  | { kind: 'refund-received'; receiptId: string }
  | { kind: 'refund-expected' }
  | { kind: 'loan-unlinked' } // a loan disbursement or prepayment — no undo exists yet, block editing
  | null;

/**
 * Whether this is the cash side of a loan or Friends & Family entry (and which), so callers route to its undo.
 * EMIs link via loan_payments.transaction_id; disbursement/fee/prepayment rows via loan_id and can't be edited.
 */
export async function getTransactionLink(id: string): Promise<TransactionLink> {
  return transactionLinkOn(await getDb(), id);
}

/** getTransactionLink on a given handle, so deleteTransaction can run it inside its own transaction (reads run one at a time: a transaction handle can't take parallel ones). */
export async function transactionLinkOn(db: AppDb, id: string): Promise<TransactionLink> {
  const loanRow = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM loan_payments WHERE transaction_id = ?',
    [id]
  );
  const personRow = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM person_ledger_entries WHERE transaction_id = ?',
    [id]
  );
  const own = await db.getFirstAsync<{ loan_id: string | null }>(
    'SELECT loan_id FROM transactions WHERE id = ?',
    [id]
  );
  if (loanRow) return { kind: 'loan', loanPaymentId: loanRow.id };
  if (personRow) return { kind: 'person' };
  if (own?.loan_id) return { kind: 'loan-unlinked' };
  const received = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM refund_receipts WHERE transaction_id = ?',
    [id]
  );
  if (received) return { kind: 'refund-received', receiptId: received.id };
  const expected = await db.getFirstAsync('SELECT id FROM refund_expectations WHERE transaction_id = ?', [
    id,
  ]);
  if (expected) return { kind: 'refund-expected' };
  return null;
}

/**
 * Deletes a plain transaction and keeps it in Recently deleted for 30 days (`{ keep: false }` is for taking back
 * an add a moment ago, which isn't worth finding later). Refuses loan-payment/person-linked ones (FKs are ON
 * DELETE SET NULL, so a raw delete would orphan the "paid" status or skew a balance): use
 * undoInstallmentPayment / undoPersonTransaction. `keepDue` makes the scheduled run it recorded due again (./keepDue).
 */
export async function deleteTransaction(
  id: string,
  { keep = true, keepDue = false }: { keep?: boolean; keepDue?: boolean } = {}
): Promise<RowSnapshot> {
  const db = await getDb();
  let snapshot: RowSnapshot | null = null;
  // Link check, capture and delete share one transaction, so the snapshot is exactly the row deleted and a
  // double-tap can't capture a row the other call is deleting.
  await db.withTransactionAsync(async (tx) => {
    if ((await transactionLinkOn(tx, id)) !== null) {
      throw new Error(
        'This entry is linked to a loan or a person, or is a tracked refund. Open its details and undo it from there.'
      );
    }
    const captured = await captureRow(tx, 'transactions', id);
    if (!captured) throw new Error('This entry is already deleted.');
    // One part alone would leave half a payment behind; a split is deleted whole (db/splits.ts).
    if (captured.row.split_id) throw new Error('This is part of a split. Delete the whole split instead.');
    await tx.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
    if (keep) await keepDeletedEntry(tx, captured);
    if (keepDue) await holdRunOn(tx, captured.row as unknown as TransactionRow);
    snapshot = captured;
  });
  const deleted = snapshot as unknown as RowSnapshot;
  await rearmAfterDelete(deleted, [deleted.row]);
  await rebuildNotificationsAfterCommit();
  if (keepDue) await rebuildAttentionNotificationsAfterCommit('recurringAlerts');
  return deleted;
}

/** Undoes `deleteTransaction` — re-inserts the exact row, never a fresh one, and takes it off Recently deleted. */
export async function restoreTransaction(snapshot: RowSnapshot): Promise<void> {
  const db = await getDb();
  let back = false;
  let released = false;
  await db.withTransactionAsync(async (tx) => {
    // Already back (restored from Recently deleted while Undo was still showing): nothing left to do.
    if (await tx.getFirstAsync('SELECT 1 FROM transactions WHERE id = ?', [String(snapshot.row.id)])) return;
    await assertRestorableEntry(tx, snapshot.row);
    await restoreRow(tx, snapshot);
    await forgetDeletedEntry(tx, String(snapshot.row.id));
    released = await releaseRunOn(tx, String(snapshot.row.id));
    back = true;
  });
  if (back) await recheckAfterUndo(snapshot, [snapshot.row]);
  if (released) await rebuildAttentionNotificationsAfterCommit('recurringAlerts');
}
