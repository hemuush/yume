import { rebuildNotificationsAfterCommit } from './afterCommit';
import { getDb, type AppDb } from './client';
import { MIN_SPLIT_PARTS, MAX_SPLIT_PARTS } from '@/lib/splitLimits';
import { newId } from '@/lib/id';
import { toLocalIsoDate } from '@/lib/date';
import { queueSpendAlerts, rearmAfterDelete, rearmBudgetAlerts, recheckAfterUndo } from './spendAlerts';
import {
  assertEditableTransactionOn,
  assertValidTransactionInput,
  insertTransactionRow,
  rowToTransaction,
} from './transactions';
import { captureRows, restoreRows, RowSnapshot } from './undoSnapshot';
import { keepDeletedEntry, forgetDeletedEntry, assertRestorableEntry } from './recentlyDeleted';
import type { TransactionRow } from './rows';
import type { Transaction, PaymentMode } from '@/types';

/**
 * Split payments: one bill (one account, date, note) spread across 2–6 expense categories. Each part is a real
 * entry in its category (budgets and Reports count it) and shares a `split_id` so Activity groups them.
 */

export interface SplitPart {
  categoryId: string;
  amountMinor: number;
}

interface SaveSplitInput {
  /** Set when editing a split: its parts are replaced as one change. */
  splitId?: string | null;
  /** Set when an ordinary entry is being split: it's replaced by the parts, in the same change. */
  replacesEntryId?: string | null;
  accountId: string;
  date: string;
  note?: string;
  parts: SplitPart[];
  paymentMode?: PaymentMode | null;
  afterWrite?: (tx: AppDb) => Promise<void>;
  /** Gets the rows an edit replaced (the old parts, or the entry that was split), for undoSplitEdit. */
  onReplaced?: (rows: RowSnapshot[]) => void;
}

/** Checks the parts, before anything is written. */
export function splitProblem(parts: SplitPart[]): string | null {
  if (parts.length < MIN_SPLIT_PARTS) return 'A split needs at least 2 parts';
  if (parts.length > MAX_SPLIT_PARTS) return 'A split can have at most 6 parts';
  if (parts.some((p) => !p.categoryId)) return 'Pick a category for every part';
  if (parts.some((p) => !Number.isSafeInteger(p.amountMinor) || p.amountMinor <= 0)) {
    return 'Every part needs an amount above zero';
  }
  return null;
}

/** Saves a split — a new one, or replacing an existing one's parts — and returns its id. */
export async function saveSplit(input: SaveSplitInput): Promise<string> {
  const problem = splitProblem(input.parts);
  if (problem) throw new Error(problem);
  const splitId = input.splitId ?? newId();
  const entries = input.parts.map((p) => ({
    type: 'expense' as const,
    accountId: input.accountId,
    categoryId: p.categoryId,
    amountMinor: p.amountMinor,
    date: input.date,
    note: input.note ?? '',
    paymentMode: input.paymentMode,
    splitId,
  }));
  const db = await getDb();
  const was: TransactionRow[] = [];
  await db.withTransactionAsync(async (tx) => {
    // A bill a repeating rule posted stays that rule's once split: it isn't everyday spending.
    let ruleId: string | null = null;
    if (input.splitId && input.replacesEntryId) throw new Error('Choose one payment to replace');
    if (input.replacesEntryId) {
      const current = await assertEditableTransactionOn(tx, input.replacesEntryId);
      if (current.type !== 'expense' || current.is_refund) throw new Error('Only an expense can be split');
      ruleId = current.rule_id ?? null;
      was.push(current);
      // The parts get new ids, so the wish would be left pointing at an entry that no longer exists.
      if (
        await tx.getFirstAsync('SELECT 1 FROM wishlist_items WHERE purchase_id = ?', [input.replacesEntryId])
      )
        throw new Error('Unlink this expense from the wishlist before splitting it');
    }
    if (input.splitId) {
      const current = await tx.getAllAsync<{ id: string; rule_id: string | null }>(
        'SELECT id, rule_id FROM transactions WHERE split_id = ?',
        [input.splitId]
      );
      if (!current.length) throw new Error('This split no longer exists');
      ruleId = current[0].rule_id;
      for (const part of current) was.push(await assertEditableTransactionOn(tx, part.id, true));
    }
    for (const entry of entries) await assertValidTransactionInput(entry, tx);
    const replaced = input.splitId
      ? await captureRows(tx, 'transactions', 'split_id = ?', [input.splitId])
      : input.replacesEntryId
        ? await captureRows(tx, 'transactions', 'id = ?', [input.replacesEntryId])
        : [];
    // Editing replaces the parts outright; the old ones aren't "deleted" in the sense of Recently deleted.
    if (input.splitId) await tx.runAsync('DELETE FROM transactions WHERE split_id = ?', [input.splitId]);
    if (input.replacesEntryId)
      await tx.runAsync('DELETE FROM transactions WHERE id = ?', [input.replacesEntryId]);
    for (const e of entries) await insertTransactionRow(tx, { ...e, ruleId });
    await input.afterWrite?.(tx);
    if (replaced.length) input.onReplaced?.(replaced);
  });
  if (was.length > 0) await rearmBudgetAlerts(was);
  // Check each category in order so parts under the same parent share the saved alert suppression.
  if (input.date.slice(0, 7) === toLocalIsoDate(new Date()).slice(0, 7)) {
    for (const categoryId of new Set(input.parts.map((part) => part.categoryId))) {
      await queueSpendAlerts(categoryId, { deferRebuild: true }).catch(() => {});
    }
  }
  // Dated earlier too: it can be on a card's bill.
  await rebuildNotificationsAfterCommit();
  return splitId;
}

/**
 * Undoes an edit of a split (or splitting an entry): the parts it saved go, and the rows it replaced come back. `saved`
 * is those parts as the edit left them; once any was changed again since, the undo is refused rather than losing that.
 */
export async function undoSplitEdit(
  splitId: string,
  replaced: RowSnapshot[],
  saved?: Transaction[]
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const parts = await tx.getAllAsync<{ id: string }>('SELECT id FROM transactions WHERE split_id = ?', [
      splitId,
    ]);
    if (!parts.length) throw new Error('This split was deleted since.');
    if (saved && partsKey(await splitPartsOn(tx, splitId)) !== partsKey(saved))
      throw new Error('This split has changed again since.');
    for (const part of parts) await assertEditableTransactionOn(tx, part.id, true);
    for (const row of replaced) await assertRestorableEntry(tx, row.row);
    await tx.runAsync('DELETE FROM transactions WHERE split_id = ?', [splitId]);
    await restoreRows(tx, replaced);
  });
  await recheckAfterUndo(
    replaced,
    replaced.map((s) => s.row)
  );
}

/** A split's parts, biggest first. */
export async function getSplitParts(splitId: string): Promise<Transaction[]> {
  return splitPartsOn(await getDb(), splitId);
}

/** What an edit form or a bulk move can change about a split, to tell whether it still is as it was saved. */
const partsKey = (parts: Transaction[]) =>
  JSON.stringify(
    parts.map((p) => [p.id, p.accountId, p.categoryId, p.amountMinor, p.date, p.note, p.paymentMode]).sort()
  );

async function splitPartsOn(db: AppDb, splitId: string): Promise<Transaction[]> {
  const rows = await db.getAllAsync<TransactionRow>(
    'SELECT * FROM transactions WHERE split_id = ? ORDER BY amount_minor DESC, created_at ASC',
    [splitId]
  );
  return rows.map(rowToTransaction);
}

/**
 * Deletes every part of a split together — it was one payment — keeping each
 * in Recently deleted. Returns the rows, for Undo.
 */
export async function deleteSplit(splitId: string): Promise<RowSnapshot[]> {
  const db = await getDb();
  let snapshots: RowSnapshot[] = [];
  // Captured in the transaction that deletes the parts, so Undo restores exactly what was removed.
  await db.withTransactionAsync(async (tx) => {
    snapshots = await captureRows(tx, 'transactions', 'split_id = ?', [splitId]);
    if (snapshots.length === 0) throw new Error('This split is already deleted.');
    for (const snapshot of snapshots) await assertEditableTransactionOn(tx, String(snapshot.row.id), true);
    await tx.runAsync('DELETE FROM transactions WHERE split_id = ?', [splitId]);
    for (const s of snapshots) await keepDeletedEntry(tx, s);
  });
  await rearmAfterDelete(
    snapshots,
    snapshots.map((s) => s.row)
  );
  await rebuildNotificationsAfterCommit();
  return snapshots;
}

/** Undoes deleteSplit: every part back exactly as it was, and off Recently deleted. */
export async function restoreSplit(snapshots: RowSnapshot[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    for (const snapshot of snapshots) await assertRestorableEntry(tx, snapshot.row);
    await restoreRows(tx, snapshots);
    for (const s of snapshots) await forgetDeletedEntry(tx, String(s.row.id));
  });
  await recheckAfterUndo(
    snapshots,
    snapshots.map((s) => s.row)
  );
}
