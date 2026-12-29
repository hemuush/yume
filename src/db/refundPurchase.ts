import type { AppDb } from './dbTypes';

/** Whether an entry is a purchase with a refund that is expected or received, and what came back. Null when it isn't. */
async function refundOf(db: AppDb, purchaseId: string) {
  return db.getFirstAsync<{
    id: string;
    due_date: string | null;
    currency: string;
    received: number;
    first_received: string | null;
  }>(
    `SELECT r.id, r.due_date, a.currency, COALESCE(SUM(t.amount_minor), 0) AS received, MIN(t.date) AS first_received
     FROM refund_expectations r JOIN transactions p ON p.id = r.transaction_id JOIN accounts a ON a.id = p.account_id
     LEFT JOIN refund_receipts rr ON rr.expectation_id = r.id LEFT JOIN transactions t ON t.id = rr.transaction_id
     WHERE r.transaction_id = ? GROUP BY r.id`,
    [purchaseId]
  );
}

/**
 * Keeps a purchase's refund right through an edit of the purchase, inside that edit: it stays a purchase in the same
 * currency, costs no less than what came back, and is dated no later than its refunds. The refunds follow its category
 * (and its label, where they were recorded with it); an expected amount above the new price comes down to it.
 */
export async function followPurchaseEditOn(
  db: AppDb,
  before: { id: string; note: string },
  after: {
    type: string;
    accountId: string;
    categoryId?: string | null;
    amountMinor: number;
    date: string;
    note: string;
  }
): Promise<ExpectedChange | null> {
  const refund = await refundOf(db, before.id);
  if (!refund) return null;
  if (after.type !== 'expense')
    throw new Error('This purchase has a refund. Undo the refund before making it something else.');
  const account = await db.getFirstAsync<{ currency: string }>('SELECT currency FROM accounts WHERE id = ?', [
    after.accountId,
  ]);
  if (account?.currency !== refund.currency)
    throw new Error('This purchase has a refund, so it has to stay in the same currency.');
  if (after.amountMinor < refund.received)
    throw new Error('The amount can’t be less than the refund already received for it.');
  if (refund.first_received && refund.first_received < after.date)
    throw new Error('The purchase can’t be dated after its refund.');
  if (refund.due_date && refund.due_date < after.date)
    throw new Error('The purchase can’t be dated after the day its refund is expected.');
  const was = await expectedOn(db, refund.id);
  await db.runAsync(
    `UPDATE refund_expectations SET expected_amount_minor = MIN(expected_amount_minor, ?),
       planned_minor = MIN(planned_minor, ?) WHERE id = ?`,
    [after.amountMinor, after.amountMinor, refund.id]
  );
  await db.runAsync(
    `UPDATE transactions SET category_id = ?
     WHERE id IN (SELECT transaction_id FROM refund_receipts WHERE expectation_id = ?)`,
    [after.categoryId ?? null, refund.id]
  );
  await db.runAsync(
    `UPDATE transactions SET note = ? WHERE note = ? AND id IN (
       SELECT transaction_id FROM refund_receipts WHERE expectation_id = ? AND created_transaction = 1)`,
    [after.note, before.note, refund.id]
  );
  const now = await expectedOn(db, refund.id);
  return was && now && was.expected !== now.expected ? { id: refund.id, was, now } : null;
}

interface Expected {
  expected: number;
  planned: number | null;
}
/** An expected refund that came down with the purchase's price, for that edit's Undo. */
export interface ExpectedChange {
  id: string;
  was: Expected;
  now: Expected;
}

function expectedOn(db: AppDb, id: string): Promise<Expected | null> {
  return db.getFirstAsync<Expected>(
    'SELECT expected_amount_minor AS expected, planned_minor AS planned FROM refund_expectations WHERE id = ?',
    [id]
  );
}

/** Expects again what was expected before that edit, unless the expectation has been changed since. */
export async function restoreExpectedOn(db: AppDb, { id, was, now }: ExpectedChange): Promise<void> {
  await db.runAsync(
    `UPDATE refund_expectations SET expected_amount_minor = ?, planned_minor = ?
     WHERE id = ? AND expected_amount_minor = ? AND planned_minor IS ?`,
    [was.expected, was.planned, id, now.expected, now.planned]
  );
}
