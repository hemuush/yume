import { recheckSpendAlerts } from './spendAlerts';
import { getDb, AppDb } from './client';
import { restoreRow, RowSnapshot } from './undoSnapshot';
import { KEEP_DAYS, DAY_MS, retentionCutoff } from './deletedRetention';
import type { TransactionRow } from './rows';

export { KEEP_DAYS, purgeExpiredDeletedEntries } from './deletedRetention';

/**
 * Entries wait here 30 days holding the exact row Undo captured, so restore keeps id, date and account.
 * Ordinary entries only (loan/person ones undo from their screens); not in backups, and a restore clears it.
 */

/** Keeps a just-deleted entry. Runs on the handle it's given, so it can join the delete's own transaction. */
export async function keepDeletedEntry(
  db: AppDb,
  snapshot: RowSnapshot,
  now: Date = new Date()
): Promise<void> {
  await db.runAsync(
    `INSERT INTO deleted_entries (id, snapshot, deleted_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET snapshot = excluded.snapshot, deleted_at = excluded.deleted_at`,
    [String(snapshot.row.id), JSON.stringify(snapshot.row), now.toISOString()]
  );
}

/** Drops an entry from the list — when Undo has already put it back. */
export async function forgetDeletedEntry(db: AppDb, id: string): Promise<void> {
  await db.runAsync('DELETE FROM deleted_entries WHERE id = ?', [id]);
}

export interface DeletedEntry {
  id: string;
  type: TransactionRow['type'];
  amountMinor: number;
  /** The entry's own date. */
  date: string;
  note: string;
  categoryId: string | null;
  accountId: string;
  /** A transfer's destination; null otherwise. */
  toAccountId: string | null;
  deletedAt: string;
  /** Whole days left before it's cleared; at least 1 while it's still here. */
  daysLeft: number;
  /** Why its current account/category cannot accept it, or null when it can be restored. */
  blockedReason: string | null;
}

export function daysLeftOf(deletedAt: string, now: Date = new Date()): number {
  const age = now.getTime() - new Date(deletedAt).getTime();
  return Math.max(1, Math.ceil(KEEP_DAYS - age / DAY_MS));
}

async function restoreReferences(db: AppDb) {
  // Archived references are valid for historical restoration; only their existence and account type matter.
  const accounts = new Map(
    (await db.getAllAsync<{ id: string; type: string }>('SELECT id, type FROM accounts')).map((r) => [
      r.id,
      r.type,
    ])
  );
  const categories = new Set(
    (await db.getAllAsync<{ id: string }>('SELECT id FROM categories')).map((r) => r.id)
  );
  return { accounts, categories };
}

function restoreBlockedReason(
  row: { account_id?: unknown; to_account_id?: unknown; category_id?: unknown; type?: unknown },
  references: Awaited<ReturnType<typeof restoreReferences>>
): string | null {
  const accountId = String(row.account_id);
  if (
    !references.accounts.has(accountId) ||
    (row.to_account_id != null && !references.accounts.has(String(row.to_account_id)))
  )
    return 'Its account no longer exists';
  if (row.category_id != null && !references.categories.has(String(row.category_id)))
    return 'Its category no longer exists';
  if (row.type !== 'transfer' && references.accounts.get(accountId) === 'savings')
    return 'Its account is now savings and only accepts transfers';
  return null;
}

export async function assertRestorableEntry(db: AppDb, row: RowSnapshot['row']): Promise<void> {
  const reason = restoreBlockedReason(row, await restoreReferences(db));
  if (reason) throw new Error(reason);
}

/** Everything in the list, newest deletion first. */
export async function listDeletedEntries(now: Date = new Date()): Promise<DeletedEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; snapshot: string; deleted_at: string }>(
    'SELECT id, snapshot, deleted_at FROM deleted_entries WHERE deleted_at >= ? ORDER BY deleted_at DESC',
    [retentionCutoff(now)]
  );
  const references = await restoreReferences(db);
  const out: DeletedEntry[] = [];
  for (const r of rows) {
    let row: TransactionRow;
    try {
      const parsed = JSON.parse(r.snapshot);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
      row = parsed as TransactionRow;
    } catch {
      continue; // A damaged snapshot can’t be shown or restored; the 30-day purge clears it.
    }
    out.push({
      id: r.id,
      type: row.type,
      amountMinor: row.amount_minor,
      date: row.date,
      note: row.note ?? '',
      categoryId: row.category_id,
      accountId: row.account_id,
      toAccountId: row.to_account_id ?? null,
      deletedAt: r.deleted_at,
      daysLeft: daysLeftOf(r.deleted_at, now),
      blockedReason: restoreBlockedReason(row, references),
    });
  }
  return out;
}

/** How many entries are waiting — for the Settings row. */
export async function countDeletedEntries(now: Date = new Date()): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) as n FROM deleted_entries WHERE deleted_at >= ?',
    [retentionCutoff(now)]
  );
  return row?.n ?? 0;
}

/** Puts one back exactly as it was, and takes it off the list. */
export async function restoreDeletedEntry(id: string, now: Date = new Date()): Promise<void> {
  const db = await getDb();
  let restored: RowSnapshot['row'][] = [];
  await db.withTransactionAsync(async (tx) => {
    const kept = await tx.getFirstAsync<{ snapshot: string }>(
      'SELECT snapshot FROM deleted_entries WHERE id = ? AND deleted_at >= ?',
      [id, retentionCutoff(now)]
    );
    if (!kept) throw new Error('This entry is no longer in Recently deleted.');
    let row: RowSnapshot['row'];
    try {
      const parsed = JSON.parse(kept.snapshot);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
        throw new Error('not a row');
      row = parsed as RowSnapshot['row'];
    } catch {
      throw new Error('This entry is damaged and can no longer be restored.');
    }
    // A part of a split payment comes back with the rest of its payment still waiting here: one part alone
    // would be half a payment that can't be edited (a split needs at least two parts).
    const together: { id: string; row: RowSnapshot['row'] }[] = [{ id, row }];
    const splitId = row.split_id;
    if (splitId) {
      const others = await tx.getAllAsync<{ id: string; snapshot: string }>(
        'SELECT id, snapshot FROM deleted_entries WHERE id != ? AND deleted_at >= ?',
        [id, retentionCutoff(now)]
      );
      for (const o of others) {
        try {
          const parsed = JSON.parse(o.snapshot);
          if (parsed && typeof parsed === 'object' && parsed.split_id === splitId) {
            together.push({ id: o.id, row: parsed as RowSnapshot['row'] });
          }
        } catch {
          // A damaged snapshot stays where it is; the 30-day purge clears it.
        }
      }
    }
    const references = await restoreReferences(tx);
    for (const entry of together) {
      const exists = await tx.getFirstAsync<{ id: string }>('SELECT id FROM transactions WHERE id = ?', [
        entry.id,
      ]);
      if (!exists) {
        const blockedReason = restoreBlockedReason(entry.row, references);
        if (blockedReason) throw new Error(blockedReason);
        await restoreRow(tx, { table: 'transactions', row: entry.row });
      }
      await tx.runAsync('DELETE FROM deleted_entries WHERE id = ?', [entry.id]);
    }
    restored = together.map((entry) => entry.row);
  });
  await recheckSpendAlerts(restored);
}

/** Empties the list for good. */
export async function emptyDeletedEntries(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM deleted_entries');
}
