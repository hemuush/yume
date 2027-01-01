import { recheckSpendAlerts } from './spendAlerts';
import { getDb, AppDb } from './client';
import { restoreRow, RowSnapshot } from './undoSnapshot';
import { releaseRunOn } from './keepDue';
import { rebuildAttentionNotificationsAfterCommit } from './afterCommit';
import { KEEP_DAYS, DAY_MS, retentionCutoff } from './deletedRetention';
import type { TransactionRow } from './rows';

export { KEEP_DAYS, purgeExpiredDeletedEntries } from './deletedRetention';

/**
 * Entries wait here 30 days holding the exact row Undo captured, so restore keeps id, date and account.
 * Ordinary entries only (loan/person ones undo from their screens); not in backups. A restore clears it, and Undo restore puts it back.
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

/**
 * How many entries still waiting to be restored use one of these accounts or categories: deleting it would strand
 * them. (JSON.stringify wrote the snapshot, so the key and the id always sit together like this.)
 */
export async function countDeletedEntriesUsing(
  db: AppDb,
  kind: 'account' | 'category',
  ids: string[],
  now: Date = new Date()
): Promise<number> {
  const keys = kind === 'account' ? ['account_id', 'to_account_id'] : ['category_id'];
  const needles = ids.flatMap((id) => keys.map((key) => `"${key}":${JSON.stringify(id)}`));
  const row = await db.getFirstAsync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM deleted_entries
     WHERE deleted_at >= ? AND (${needles.map(() => 'instr(snapshot, ?) > 0').join(' OR ')})`,
    [retentionCutoff(now), ...needles]
  );
  return row?.n ?? 0;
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
  /** Money back for a purchase: it goes under a spending category. */
  isRefund: boolean;
  /** A transfer's destination; null otherwise. */
  toAccountId: string | null;
  deletedAt: string;
  /** Whole days left before it's cleared; at least 1 while it's still here. */
  daysLeft: number;
  /** Why its current account/category cannot accept it, or null when it can be restored. */
  blockedReason: string | null;
  /** What has to be picked again before it can go back: gone for good, or an account that no longer takes it. */
  needs: { account: boolean; toAccount: boolean; category: boolean };
}

/** Picked in place of what is gone. Each is used only where the entry's own can't be. */
export interface RestoreChoice {
  accountId?: string;
  toAccountId?: string;
  categoryId?: string;
}

export function daysLeftOf(deletedAt: string, now: Date = new Date()): number {
  const age = now.getTime() - new Date(deletedAt).getTime();
  return Math.max(1, Math.ceil(KEEP_DAYS - age / DAY_MS));
}

export async function restoreReferences(db: AppDb) {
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

/** Which of an entry's references can't take it back as things stand (the parts of restoreBlockedReason). */
function restoreNeeds(
  row: { account_id?: unknown; to_account_id?: unknown; category_id?: unknown; type?: unknown },
  references: Awaited<ReturnType<typeof restoreReferences>>
): DeletedEntry['needs'] {
  const accountType = references.accounts.get(String(row.account_id));
  return {
    account: accountType === undefined || (row.type !== 'transfer' && accountType === 'savings'),
    toAccount: row.to_account_id != null && !references.accounts.has(String(row.to_account_id)),
    category: row.category_id != null && !references.categories.has(String(row.category_id)),
  };
}

export async function assertRestorableEntry(
  db: AppDb,
  row: RowSnapshot['row'],
  /** Already read, when many go back together. */
  references?: Awaited<ReturnType<typeof restoreReferences>>
): Promise<void> {
  const reason = restoreBlockedReason(row, references ?? (await restoreReferences(db)));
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
      isRefund: row.is_refund === 1,
      toAccountId: row.to_account_id ?? null,
      deletedAt: r.deleted_at,
      daysLeft: daysLeftOf(r.deleted_at, now),
      blockedReason: restoreBlockedReason(row, references),
      needs: restoreNeeds(row, references),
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

/**
 * Puts one back exactly as it was, and takes it off the list. When its account or category is gone, `choice` says what
 * to file it under instead; everything else about it stays as it was.
 */
export async function restoreDeletedEntry(
  id: string,
  now: Date = new Date(),
  choice: RestoreChoice = {}
): Promise<void> {
  const db = await getDb();
  const restored: RowSnapshot['row'][] = [];
  let released = false;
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
        const needs = restoreNeeds(entry.row, references);
        const replaced =
          (needs.account && choice.accountId) ||
          (needs.toAccount && choice.toAccountId) ||
          (needs.category && choice.categoryId);
        const row = !replaced
          ? entry.row
          : {
              ...entry.row,
              ...(needs.account && choice.accountId ? { account_id: choice.accountId } : {}),
              ...(needs.toAccount && choice.toAccountId ? { to_account_id: choice.toAccountId } : {}),
              ...(needs.category && choice.categoryId ? { category_id: choice.categoryId } : {}),
            };
        const blockedReason = restoreBlockedReason(row, references);
        if (blockedReason) throw new Error(blockedReason);
        if (replaced) await assertRefiledEntry(tx, row);
        await restoreRow(tx, { table: 'transactions', row });
        // As filed now: a category picked in place of the old one is the one whose budget it counts in.
        restored.push(row);
        if (await releaseRunOn(tx, entry.id)) released = true;
      }
      await tx.runAsync('DELETE FROM deleted_entries WHERE id = ?', [entry.id]);
    }
  });
  await recheckSpendAlerts(restored);
  if (released) await rebuildAttentionNotificationsAfterCommit('recurringAlerts');
}

/** An entry filed somewhere new has to fit there, as one typed in would: the right kind of category, a real transfer. */
async function assertRefiledEntry(tx: AppDb, row: RowSnapshot['row']): Promise<void> {
  if (row.type === 'transfer') {
    if (row.account_id === row.to_account_id) throw new Error('Pick two different accounts.');
    const accounts = await tx.getAllAsync<{ currency: string }>(
      'SELECT currency FROM accounts WHERE id IN (?, ?)',
      [row.account_id, row.to_account_id]
    );
    if (new Set(accounts.map((a) => a.currency)).size > 1)
      throw new Error('Pick two accounts in the same currency.');
    return;
  }
  const category = await tx.getFirstAsync<{ kind: string }>('SELECT kind FROM categories WHERE id = ?', [
    row.category_id,
  ]);
  const wanted = row.type === 'expense' || row.is_refund === 1 ? 'expense' : 'income';
  if (category?.kind !== wanted)
    throw new Error(wanted === 'expense' ? 'Pick a spending category.' : 'Pick an income category.');
}

/** Empties the list for good. */
export async function emptyDeletedEntries(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM deleted_entries');
}
