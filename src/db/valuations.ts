import { getDb, type AppDb } from './client';
import { setHoldingUnits } from './accounts';
import { newId } from '@/lib/id';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { assertValidIsoDate, toLocalIsoDate } from '@/lib/date';
import { correctionsSql, recordedAfterValueSql } from './valuationSql';
import { captureRow, restoreRow, RowSnapshot } from './undoSnapshot';

/** What a tracked account was worth on a date, as you entered it. */
export interface Valuation {
  id: string;
  accountId: string;
  /** YYYY-MM-DD. */
  date: string;
  valueMinor: number;
  /** Invested (opening + transfers in) as of that date. */
  investedMinor: number;
  /** Transfers out as of that date. */
  takenOutMinor: number;
  /** value + taken out − invested at that date. */
  gainMinor: number;
}

interface ValuationRow {
  id: string;
  account_id: string;
  date: string;
  value_minor: number;
  invested_minor: number;
  taken_out_minor: number;
}

function rowToValuation(r: ValuationRow): Valuation {
  return {
    id: r.id,
    accountId: r.account_id,
    date: r.date,
    valueMinor: r.value_minor,
    investedMinor: r.invested_minor,
    takenOutMinor: r.taken_out_minor,
    gainMinor: r.value_minor + r.taken_out_minor - r.invested_minor,
  };
}

const VALUATION_SELECT = `SELECT v.id, v.account_id, v.date, v.value_minor,
    a.opening_balance_minor + ${correctionsSql('a', 'v.date')} + COALESCE((
      SELECT SUM(t.amount_minor) FROM transactions t
      WHERE t.type = 'transfer' AND t.to_account_id = v.account_id AND t.date <= v.date
        AND NOT COALESCE(${recordedAfterValueSql}, 0)
    ), 0) AS invested_minor,
    COALESCE((
      SELECT SUM(t.amount_minor) FROM transactions t
      WHERE t.type = 'transfer' AND t.account_id = v.account_id AND t.date <= v.date
        AND NOT COALESCE(${recordedAfterValueSql}, 0)
    ), 0) AS taken_out_minor
  FROM account_valuations v JOIN accounts a ON a.id = v.account_id`;

function assertInput(input: { date: string; valueMinor: number }): void {
  assertValidIsoDate(input.date);
  if (!Number.isSafeInteger(input.valueMinor) || input.valueMinor < 0) {
    throw new Error('Enter what it is worth, as zero or more');
  }
  // Units times price has no field limit of its own, and a restore refuses a backup holding more than this.
  if (input.valueMinor > MAX_AMOUNT_MINOR) throw new Error('That value is too large');
}

const isToday = (date: string) => date === toLocalIsoDate(new Date());

/**
 * When an updated value was typed in: now for today's, so what was recorded before counts as in it. A past day's keeps
 * the time it had, or none once moved to another date.
 */
const savedAtSql = (date: string) =>
  // `date` has passed assertValidIsoDate, so it is digits and dashes only.
  isToday(date) ? "datetime('now')" : `CASE WHEN date = '${date}' THEN saved_at END`;

/** A tracked account's value updates, newest first. */
export async function listValuations(accountId: string): Promise<Valuation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ValuationRow>(
    `${VALUATION_SELECT} WHERE v.account_id = ? ORDER BY v.date DESC, v.created_at DESC, v.rowid DESC`,
    [accountId]
  );
  return rows.map(rowToValuation);
}

async function getValuation(db: AppDb, id: string): Promise<Valuation> {
  const row = await db.getFirstAsync<ValuationRow>(`${VALUATION_SELECT} WHERE v.id = ?`, [id]);
  if (!row) throw new Error('That value update no longer exists.');
  return rowToValuation(row);
}

/**
 * Records what a tracked account is worth on a date. A second update for the same date replaces the first,
 * since two answers for the same day would leave the later-saved one winning anyway.
 */
export async function addValuation(
  accountId: string,
  input: { date: string; valueMinor: number; units?: number | null }
): Promise<Valuation> {
  assertInput(input);
  const db = await getDb();
  let saved!: Valuation;
  await db.withTransactionAsync(async (tx) => {
    const savedId = await writeValuation(tx, accountId, input);
    if (input.units !== undefined && (await isLatestValuation(tx, accountId, input.date)))
      await setHoldingUnits(accountId, input.units, tx);
    saved = await getValuation(tx, savedId);
  });
  return saved;
}

/** Units are what you hold now, so a value filled in for an earlier date must not replace them. */
async function isLatestValuation(tx: AppDb, accountId: string, date: string): Promise<boolean> {
  return !(await tx.getFirstAsync(
    'SELECT 1 FROM account_valuations WHERE account_id = ? AND date > ? LIMIT 1',
    [accountId, date]
  ));
}

/** Writes one value inside the caller's transaction, so two quick saves for the same day can't both insert. */
async function writeValuation(
  tx: AppDb,
  accountId: string,
  input: { date: string; valueMinor: number }
): Promise<string> {
  const account = await tx.getFirstAsync<{ tracked: number }>('SELECT tracked FROM accounts WHERE id = ?', [
    accountId,
  ]);
  if (!account) throw new Error('Account not found');
  if (!account.tracked) throw new Error('Make this account an investment first.');
  const existing = await tx.getFirstAsync<{ id: string }>(
    'SELECT id FROM account_valuations WHERE account_id = ? AND date = ?',
    [accountId, input.date]
  );
  if (existing) {
    await tx.runAsync(
      `UPDATE account_valuations SET value_minor = ?, saved_at = ${savedAtSql(input.date)} WHERE id = ?`,
      [input.valueMinor, existing.id]
    );
    return existing.id;
  }
  const id = newId();
  await tx.runAsync(
    `INSERT INTO account_valuations (id, account_id, date, value_minor, saved_at)
     VALUES (?, ?, ?, ?, ${isToday(input.date) ? "datetime('now')" : 'NULL'})`,
    [id, accountId, input.date, input.valueMinor]
  );
  return id;
}

/** What is left of a holding after a withdrawal, as today's value, inside the transaction that saves the withdrawal. */
export async function recordHoldingLeftOn(
  tx: AppDb,
  left: { accountId: string; valueMinor: number; units?: number | null }
): Promise<void> {
  const date = toLocalIsoDate(new Date());
  assertInput({ date, valueMinor: left.valueMinor });
  await writeValuation(tx, left.accountId, { date, valueMinor: left.valueMinor });
  if (left.units !== undefined) await setHoldingUnits(left.accountId, left.units, tx);
}

export async function updateValuation(
  id: string,
  input: { date: string; valueMinor: number; units?: number | null }
): Promise<Valuation> {
  assertInput(input);
  const db = await getDb();
  let saved!: Valuation;
  await db.withTransactionAsync(async (tx) => {
    const current = await tx.getFirstAsync<{ account_id: string }>(
      'SELECT account_id FROM account_valuations WHERE id = ?',
      [id]
    );
    if (!current) throw new Error('That value update no longer exists.');
    const clash = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM account_valuations WHERE account_id = ? AND date = ? AND id != ?',
      [current.account_id, input.date, id]
    );
    if (clash) throw new Error('You already have a value update for that date. Edit that one instead.');
    await tx.runAsync(
      `UPDATE account_valuations SET saved_at = ${savedAtSql(input.date)}, date = ?, value_minor = ? WHERE id = ?`,
      [input.date, input.valueMinor, id]
    );
    if (input.units !== undefined && (await isLatestValuation(tx, current.account_id, input.date)))
      await setHoldingUnits(current.account_id, input.units, tx);
    saved = await getValuation(tx, id);
  });
  return saved;
}

export async function deleteValuation(id: string): Promise<RowSnapshot> {
  const db = await getDb();
  let snapshot: RowSnapshot | null = null;
  await db.withTransactionAsync(async (tx) => {
    snapshot = await captureRow(tx, 'account_valuations', id);
    if (!snapshot) throw new Error('That value update is already deleted.');
    await tx.runAsync('DELETE FROM account_valuations WHERE id = ?', [id]);
  });
  return snapshot as unknown as RowSnapshot;
}

/** Undoes `deleteValuation` — re-inserts the exact row. */
export async function restoreValuation(snapshot: RowSnapshot): Promise<void> {
  const db = await getDb();
  await restoreRow(db, snapshot);
}

/** One value update of a tracked account, with the update before it (for "+₹4,400 since 12 Sep"). */
export interface ValuationEvent {
  id: string;
  accountId: string;
  date: string;
  valueMinor: number;
  previousMinor: number | null;
  previousDate: string | null;
}

/** Value updates of tracked accounts dated within a range, newest first: Activity's Invest chip lists them. */
export async function listValuationEvents(fromDate: string, toDate: string): Promise<ValuationEvent[]> {
  assertValidIsoDate(fromDate);
  assertValidIsoDate(toDate);
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    account_id: string;
    date: string;
    value_minor: number;
    prev_value: number | null;
    prev_date: string | null;
  }>(
    `SELECT v.id, v.account_id, v.date, v.value_minor,
       (SELECT p.value_minor FROM account_valuations p
         WHERE p.account_id = v.account_id AND p.date < v.date ORDER BY p.date DESC LIMIT 1) AS prev_value,
       (SELECT p.date FROM account_valuations p
         WHERE p.account_id = v.account_id AND p.date < v.date ORDER BY p.date DESC LIMIT 1) AS prev_date
     FROM account_valuations v JOIN accounts a ON a.id = v.account_id
     WHERE a.tracked = 1 AND v.date >= ? AND v.date <= ?
     ORDER BY v.date DESC, v.created_at DESC, v.rowid DESC`,
    [fromDate, toDate]
  );
  return rows.map((r) => ({
    id: r.id,
    accountId: r.account_id,
    date: r.date,
    valueMinor: r.value_minor,
    previousMinor: r.prev_value,
    previousDate: r.prev_date,
  }));
}
