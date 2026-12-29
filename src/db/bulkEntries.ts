import { getDb } from './client';
import type { AppDb } from './dbTypes';
import type { TransactionRow } from './rows';
import { rebuildNotificationsAfterCommit } from './afterCommit';
import {
  assertRestorableEntry,
  forgetDeletedEntry,
  keepDeletedEntry,
  restoreReferences,
} from './recentlyDeleted';
import { transactionLinkOn, type TransactionLink } from './transactions';
import { rearmAfterDelete, rearmBudgetAlerts, recheckAfterUndo, recheckSpendAlerts } from './spendAlerts';
import { captureRow, restoreRow, type RowSnapshot } from './undoSnapshot';

/**
 * Several entries at once, from Activity's Select: file them under another category or account, or delete them. An
 * entry the change doesn't suit is skipped and counted, never half-changed; the rest go through together or not at all,
 * and one Undo takes them all back.
 */

export type SkipReason = 'loan' | 'person' | 'refund' | 'split' | 'transfer' | 'kind' | 'currency' | 'gone';

export interface BulkResult {
  changed: number;
  /** How many were left alone, and why. An entry already where it was asked to go is in neither count. */
  skipped: Partial<Record<SkipReason, number>>;
  undo: BulkUndo;
}

export type BulkUndo =
  | { kind: 'move'; column: 'category_id' | 'account_id'; to: string; moved: { id: string; from: string }[] }
  | { kind: 'delete'; rows: RowSnapshot[] };

const LINK_REASON: Record<NonNullable<TransactionLink>['kind'], SkipReason> = {
  loan: 'loan',
  'loan-unlinked': 'loan',
  person: 'person',
  'refund-expected': 'refund',
  'refund-received': 'refund',
};

/** Which of these entries `transactionLinkOn` may have something to say about, asked once for many (a month can be picked). */
async function possiblyLinked(tx: AppDb, ids: string[]): Promise<Set<string>> {
  const linked = new Set<string>();
  const AT_ONCE = 200;
  for (let i = 0; i < ids.length; i += AT_ONCE) {
    const some = ids.slice(i, i + AT_ONCE);
    const these = `IN (${some.map(() => '?').join(', ')})`;
    const rows = await tx.getAllAsync<{ id: string }>(
      `SELECT transaction_id AS id FROM loan_payments WHERE transaction_id ${these}
       UNION SELECT transaction_id FROM person_ledger_entries WHERE transaction_id ${these}
       UNION SELECT transaction_id FROM refund_receipts WHERE transaction_id ${these}
       UNION SELECT transaction_id FROM refund_expectations WHERE transaction_id ${these}
       UNION SELECT id FROM transactions WHERE +loan_id IS NOT NULL AND id ${these}`,
      [some, some, some, some, some].flat()
    );
    for (const row of rows) linked.add(row.id);
  }
  return linked;
}

/** Runs `act` on each entry still there and not tied to something else; it says why it left one alone, or null. */
async function forEachPlain(
  tx: AppDb,
  ids: string[],
  act: (row: TransactionRow) => Promise<SkipReason | null>
): Promise<BulkResult['skipped']> {
  const skipped: BulkResult['skipped'] = {};
  const unique = [...new Set(ids)];
  const linked = await possiblyLinked(tx, unique);
  for (const id of unique) {
    const row = await tx.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
    const link = row && linked.has(id) ? await transactionLinkOn(tx, id) : null;
    const reason = !row ? 'gone' : link ? LINK_REASON[link.kind] : await act(row);
    if (reason) skipped[reason] = (skipped[reason] ?? 0) + 1;
  }
  return skipped;
}

/** Files entries under a category. Income only goes to an income category, spending and refunds to a spending one. */
export async function moveEntriesToCategory(ids: string[], categoryId: string): Promise<BulkResult> {
  const db = await getDb();
  const moved: { id: string; from: string }[] = [];
  const spent: TransactionRow[] = [];
  let skipped: BulkResult['skipped'] = {};
  await db.withTransactionAsync(async (tx) => {
    const category = await tx.getFirstAsync<{ kind: string; archived: number }>(
      'SELECT kind, archived FROM categories WHERE id = ?',
      [categoryId]
    );
    if (!category || category.archived) throw new Error('That category is no longer in use. Pick another.');
    skipped = await forEachPlain(tx, ids, async (row) => {
      if (row.type === 'transfer') return 'transfer';
      if ((row.type === 'expense' || row.is_refund ? 'expense' : 'income') !== category.kind) return 'kind';
      if (row.category_id === categoryId) return null;
      await tx.runAsync('UPDATE transactions SET category_id = ? WHERE id = ?', [categoryId, row.id]);
      moved.push({ id: row.id, from: String(row.category_id) });
      spent.push(row, { ...row, category_id: categoryId });
      return null;
    });
  });
  if (moved.length) await recheckCategories(spent);
  return {
    changed: moved.length,
    skipped,
    undo: { kind: 'move', column: 'category_id', to: categoryId, moved },
  };
}

/**
 * Moves entries to another account of the same currency (the amounts mean nothing in another). A split moves only when
 * every part is picked, since it is one payment; a transfer has two accounts, so it is edited on its own.
 */
export async function moveEntriesToAccount(ids: string[], accountId: string): Promise<BulkResult> {
  const db = await getDb();
  const moved: { id: string; from: string }[] = [];
  let skipped: BulkResult['skipped'] = {};
  await db.withTransactionAsync(async (tx) => {
    const account = await tx.getFirstAsync<{ type: string; currency: string; archived: number }>(
      'SELECT type, currency, archived FROM accounts WHERE id = ?',
      [accountId]
    );
    if (!account || account.archived) throw new Error('That account is no longer in use. Pick another.');
    if (account.type === 'savings')
      throw new Error('Savings accounts can’t be used for income or expenses. Pick another account.');
    const picked = new Set(ids);
    skipped = await forEachPlain(tx, ids, async (row) => {
      if (row.type === 'transfer') return 'transfer';
      if (row.account_id === accountId) return null;
      if (!(await wholeSplitPicked(tx, row, picked))) return 'split';
      const from = await tx.getFirstAsync<{ currency: string }>(
        'SELECT currency FROM accounts WHERE id = ?',
        [row.account_id]
      );
      if (from?.currency !== account.currency) return 'currency';
      await tx.runAsync('UPDATE transactions SET account_id = ? WHERE id = ?', [accountId, row.id]);
      moved.push({ id: row.id, from: row.account_id });
      return null;
    });
  });
  if (moved.length) await rebuildNotificationsAfterCommit();
  return {
    changed: moved.length,
    skipped,
    undo: { kind: 'move', column: 'account_id', to: accountId, moved },
  };
}

/** Deletes entries, each kept in Recently deleted. A split goes only when every part is picked. */
export async function deleteEntries(ids: string[]): Promise<BulkResult> {
  const db = await getDb();
  const rows: RowSnapshot[] = [];
  let skipped: BulkResult['skipped'] = {};
  await db.withTransactionAsync(async (tx) => {
    const picked = new Set(ids);
    skipped = await forEachPlain(tx, ids, async (row) => {
      if (!(await wholeSplitPicked(tx, row, picked))) return 'split';
      const snapshot = await captureRow(tx, 'transactions', row.id);
      if (!snapshot) return 'gone';
      rows.push(snapshot);
      return null;
    });
    // After the pass: a split's parts are checked against each other, so none may be gone yet.
    for (const snapshot of rows) {
      await tx.runAsync('DELETE FROM transactions WHERE id = ?', [snapshot.row.id]);
      await keepDeletedEntry(tx, snapshot);
    }
  });
  if (rows.length) {
    await rearmAfterDelete(
      rows,
      rows.map((snapshot) => snapshot.row)
    );
    await rebuildNotificationsAfterCommit();
  }
  return { changed: rows.length, skipped, undo: { kind: 'delete', rows } };
}

/** Whether every part of the payment this entry belongs to is picked too, and none of them is tied to something else. */
async function wholeSplitPicked(
  tx: AppDb,
  row: TransactionRow,
  picked: ReadonlySet<string>
): Promise<boolean> {
  if (!row.split_id) return true;
  const parts = await tx.getAllAsync<{ id: string }>('SELECT id FROM transactions WHERE split_id = ?', [
    row.split_id,
  ]);
  for (const part of parts) if (!picked.has(part.id) || (await transactionLinkOn(tx, part.id))) return false;
  return true;
}

/** Takes one bulk change back, all of it. An entry moved again or deleted since is left where it is now. */
export async function undoBulkChange(undo: BulkUndo): Promise<void> {
  const db = await getDb();
  const spent: TransactionRow[] = [];
  await db.withTransactionAsync(async (tx) => {
    if (undo.kind === 'delete') {
      const references = await restoreReferences(tx);
      for (const snapshot of undo.rows) {
        const back = await tx.getFirstAsync('SELECT 1 FROM transactions WHERE id = ?', [snapshot.row.id]);
        if (back) continue; // Restored from Recently deleted already.
        await assertRestorableEntry(tx, snapshot.row, references);
        await restoreRow(tx, snapshot);
        await forgetDeletedEntry(tx, String(snapshot.row.id));
      }
      return;
    }
    for (const { id, from } of undo.moved) {
      const row = await tx.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
      if (row && undo.column === 'category_id') spent.push(row, { ...row, category_id: from });
    }
    for (const { id, from } of undo.moved)
      await tx.runAsync(`UPDATE transactions SET ${undo.column} = ? WHERE id = ? AND ${undo.column} = ?`, [
        from,
        id,
        undo.to,
      ]);
  });
  if (undo.kind === 'delete')
    await recheckAfterUndo(
      undo.rows,
      undo.rows.map((snapshot) => snapshot.row)
    );
  else if (spent.length) await recheckCategories(spent);
  else await rebuildNotificationsAfterCommit();
}

/** Budgets both the old and the new categories take part in: their alerts are checked again. */
async function recheckCategories(rows: TransactionRow[]): Promise<void> {
  await rearmBudgetAlerts(rows);
  await recheckSpendAlerts(rows);
}
