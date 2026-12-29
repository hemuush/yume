import { getDb } from './client';
import { rebuildNotificationsAfterCommit } from './afterCommit';
import { captureRow, restoreRow, type RowSnapshot } from './undoSnapshot';
import { ledgerFlowSql } from './valuationSql';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { toLocalIsoDate } from '@/lib/date';
import { newId } from '@/lib/id';

/**
 * "Set actual balance": when the bank, wallet or cash in hand says something else than the entries add up to, the
 * difference is kept as one correction dated that day. It is part of the balance from then on and of nothing else: not
 * an entry, not spending, not income, and earlier months keep the balances they had.
 */
export interface BalanceCorrection {
  id: string;
  accountId: string;
  /** YYYY-MM-DD. */
  date: string;
  /** What it added to the balance; negative when it took some off. */
  amountMinor: number;
}

/** Saves the difference between `actualMinor` and the balance now. A card's balance is negative while money is owed. */
export async function setActualBalance(
  accountId: string,
  actualMinor: number,
  today: string = toLocalIsoDate(new Date())
): Promise<BalanceCorrection> {
  if (!Number.isSafeInteger(actualMinor) || Math.abs(actualMinor) > MAX_AMOUNT_MINOR)
    throw new Error('Enter a valid balance');
  const db = await getDb();
  const id = newId();
  let amountMinor = 0;
  await db.withTransactionAsync(async (tx) => {
    // The balance is read where the correction is written: an entry saved in between can't end up counted twice.
    const account = await tx.getFirstAsync<{ balance: number; tracked: number }>(
      `SELECT a.opening_balance_minor + ${ledgerFlowSql('a')} AS balance, a.tracked AS tracked FROM accounts a WHERE a.id = ?`,
      [accountId]
    );
    if (!account) throw new Error('Account not found');
    if (account.tracked) throw new Error('An investment’s value is set with Update value instead.');
    amountMinor = actualMinor - account.balance;
    if (amountMinor === 0) throw new Error('That is the balance it has now');
    if (Math.abs(amountMinor) > MAX_AMOUNT_MINOR) throw new Error('That difference is too large');
    await tx.runAsync(
      'INSERT INTO balance_corrections (id, account_id, date, amount_minor) VALUES (?, ?, ?, ?)',
      [id, accountId, today, amountMinor]
    );
  });
  await rebuildNotificationsAfterCommit();
  return { id, accountId, date: today, amountMinor };
}

/** An account's corrections, newest first. */
export async function listBalanceCorrections(accountId: string): Promise<BalanceCorrection[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; date: string; amount_minor: number }>(
    'SELECT id, date, amount_minor FROM balance_corrections WHERE account_id = ? ORDER BY date DESC, created_at DESC, rowid DESC',
    [accountId]
  );
  return rows.map((r) => ({ id: r.id, accountId, date: r.date, amountMinor: r.amount_minor }));
}

/** What corrections added to an account up to `statementDate`, and after it up to `today` (a card's bill needs both). */
export async function getCorrectedMinor(
  accountId: string,
  statementDate: string,
  today: string
): Promise<{ before: number; since: number }> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ before: number | null; since: number | null }>(
    `SELECT SUM(CASE WHEN date <= ? THEN amount_minor ELSE 0 END) AS before,
       SUM(CASE WHEN date > ? AND date <= ? THEN amount_minor ELSE 0 END) AS since
     FROM balance_corrections WHERE account_id = ?`,
    [statementDate, statementDate, today, accountId]
  );
  return { before: row?.before ?? 0, since: row?.since ?? 0 };
}

/** Takes a correction back: the balance is what the entries add up to again. Returns the row, for Undo. */
export async function removeBalanceCorrection(id: string): Promise<RowSnapshot> {
  const db = await getDb();
  let snapshot: RowSnapshot | null = null;
  await db.withTransactionAsync(async (tx) => {
    snapshot = await captureRow(tx, 'balance_corrections', id);
    if (!snapshot) throw new Error('This correction is already removed.');
    await tx.runAsync('DELETE FROM balance_corrections WHERE id = ?', [id]);
  });
  await rebuildNotificationsAfterCommit();
  return snapshot as unknown as RowSnapshot;
}

/** Undoes `removeBalanceCorrection`. */
export async function restoreBalanceCorrection(snapshot: RowSnapshot): Promise<void> {
  const db = await getDb();
  await restoreRow(db, snapshot);
  await rebuildNotificationsAfterCommit();
}
