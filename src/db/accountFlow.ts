import { countedRange } from './countedRange';
import { getDb } from './client';

export interface AccountFlow {
  /** Everything in: income plus transfers in from your other accounts. */
  inMinor: number;
  /** Everything out: expenses plus transfers out to your other accounts. */
  outMinor: number;
  incomeMinor: number;
  transferInMinor: number;
  expenseMinor: number;
  transferOutMinor: number;
}

/**
 * Money in (income, transfers in) vs out (expenses, transfers out) over an inclusive date range, kept apart
 * so pass-through accounts differ from spending ones. Own currency: no default-currency filter.
 */
export async function getAccountFlow(
  accountId: string,
  /** Without a start: everything up to `end`. */
  period: { start?: string; end: string }
): Promise<AccountFlow> {
  const range = period.start == null ? period : countedRange({ start: period.start, end: period.end });
  const db = await getDb();
  // From the beginning, each sum reads the account's covering index (the plus keeps SQLite off the date one, which
  // would look up every row of the account); a short range finds its few rows by date.
  const inRange = range.start == null ? '+date <= ?' : 'date >= ? AND date <= ?';
  const dates = range.start == null ? [range.end] : [range.start, range.end];
  const sumOf = (type: 'income' | 'expense' | 'transfer', side: 'account_id' | 'to_account_id') =>
    `(SELECT SUM(amount_minor) FROM transactions WHERE ${side} = ? AND type = '${type}' AND ${inRange})`;
  const row = await db.getFirstAsync<{
    income: number | null;
    transfer_in: number | null;
    expense: number | null;
    transfer_out: number | null;
  }>(
    `SELECT
       ${sumOf('income', 'account_id')} AS income,
       ${sumOf('transfer', 'to_account_id')} AS transfer_in,
       ${sumOf('expense', 'account_id')} AS expense,
       ${sumOf('transfer', 'account_id')} AS transfer_out`,
    [1, 2, 3, 4].flatMap(() => [accountId, ...dates])
  );
  const incomeMinor = row?.income ?? 0;
  const transferInMinor = row?.transfer_in ?? 0;
  const expenseMinor = row?.expense ?? 0;
  const transferOutMinor = row?.transfer_out ?? 0;
  return {
    inMinor: incomeMinor + transferInMinor,
    outMinor: expenseMinor + transferOutMinor,
    incomeMinor,
    transferInMinor,
    expenseMinor,
    transferOutMinor,
  };
}
