/**
 * SQL for a tracked account's value, derived: ledger balance (opening + income + transfers in − expenses −
 * transfers out) plus the latest valuation's gap against the ledger on its date; later entries then move it.
 */
import { toLocalIsoDate } from '@/lib/date';

/**
 * Every entry's effect on account `a` (the caller's accounts alias): income in, spending and transfers out,
 * transfers in. Two sums: entries from the account, and transfers into it. Each
 * runs on its own covering index (idx_transactions_account_flow / _to_account_flow), where one query with
 * "account_id = a OR to_account_id = a" had to look up every entry's row. `dateBound`, if given, is a SQL
 * expression the entry's date must be on or before (e.g. a valuation's date). The plus in front of the entry's date
 * keeps SQLite on those covering indexes: given the date plainly it picks the one on account and date, which then
 * looks up every row.
 */
export function ledgerFlowSql(a: string, dateBound?: string): string {
  const upTo = dateBound ? ` AND +t.date <= ${dateBound}` : '';
  return `(COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount_minor ELSE -t.amount_minor END)
       FROM transactions t WHERE t.account_id = ${a}.id${upTo}), 0)
     + COALESCE((SELECT SUM(t.amount_minor) FROM transactions t WHERE t.to_account_id = ${a}.id${upTo}), 0)
     + ${correctionsSql(a, dateBound)})`;
}

/**
 * What account `a` holds today: an entry dated later is not in the account yet, so it counts from its day on. The date
 * is written into the SQL, so callers bind nothing for it.
 */
export function flowToTodaySql(a: string): string {
  return ledgerFlowSql(a, `'${toLocalIsoDate(new Date())}'`);
}

/** What "Set actual balance" has added to (or taken off) account `a`, up to `dateBound` when given. */
export function correctionsSql(a: string, dateBound?: string): string {
  return `COALESCE((SELECT SUM(b.amount_minor) FROM balance_corrections b
       WHERE b.account_id = ${a}.id${dateBound ? ` AND b.date <= ${dateBound}` : ''}), 0)`;
}

/**
 * Entry `t` belongs to valuation `v`'s day but was recorded after the value was typed in, so the value doesn't hold it.
 * Never true for a value without a saved time (one from before Yume kept it, or for a past day).
 */
export const recordedAfterValueSql = `(t.date = v.date AND t.created_at > v.saved_at)`;

/** What the entries recorded after valuation `v`, on its own day, did to account `a`. */
function flowAfterValueSql(a: string): string {
  const late = `AND v.saved_at IS NOT NULL AND ${recordedAfterValueSql}`;
  return `(COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount_minor ELSE -t.amount_minor END)
       FROM transactions t WHERE t.account_id = ${a}.id ${late}), 0)
     + COALESCE((SELECT SUM(t.amount_minor) FROM transactions t WHERE t.to_account_id = ${a}.id ${late}), 0))`;
}

/** The tail of a "latest valuation of account `a`" query: newest date, then newest entry. */
function latestValuationFrom(a: string, cutoff?: string): string {
  return `FROM account_valuations v
     WHERE v.account_id = ${a}.id${cutoff ? ` AND v.date <= ${cutoff}` : ''}
     ORDER BY v.date DESC, v.created_at DESC, v.rowid DESC LIMIT 1`;
}

/**
 * The latest valuation's gap from the ledger when it was saved (see recordedAfterValueSql): add it to the ledger balance for the value. 0 if
 * untracked/unvalued. `cutoff`, if given, is a SQL expression for a date after which valuations are ignored.
 */
export function valuationAdjSql(a: string, cutoff?: string): string {
  return `CASE WHEN ${a}.tracked = 1 THEN COALESCE((
    SELECT v.value_minor - ${a}.opening_balance_minor - ${ledgerFlowSql(a, 'v.date')} + ${flowAfterValueSql(a)}
    ${latestValuationFrom(a, cutoff)}
  ), 0) ELSE 0 END`;
}

/** The latest valuation's date, for the "updated 28 Sep" line. */
export function latestValuedAtSql(a: string): string {
  return `(SELECT v.date ${latestValuationFrom(a)})`;
}

/** The latest valuation's value. */
export function latestValueSql(a: string): string {
  return `(SELECT v.value_minor ${latestValuationFrom(a)})`;
}
