import { getDb } from './client';
import { countedRange } from './countedRange';
import { toLocalIsoDate } from '@/lib/date';
import { INCOME_ROWS, PUBLIC_CATEGORY_FAMILY, SPEND_AMOUNT, SPEND_ROWS } from './spendSql';

export interface EntryMonth {
  /** `YYYY-MM`. */
  month: string;
  /** Every entry that month, in any currency. */
  count: number;
  /** Net spending in `currency`, including negative months so refunds reconcile across a year. */
  spentMinor: number;
}

/**
 * One row per month that has entries, so the export picker offers only real months and can say what is in them.
 * `excludeSensitive` (amounts are hidden) leaves savings and investments out of the spending, as Reports does;
 * the count stays that of the file, which holds every entry. This month counts up to `today`, as its file does.
 */
export async function listEntryMonths(
  currency: string,
  excludeSensitive = false,
  today = toLocalIsoDate(new Date())
): Promise<EntryMonth[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ month: string; count: number; spent: number | null }>(
    `SELECT substr(t.date, 1, 7) AS month,
            COUNT(*) AS count,
            SUM(CASE WHEN a.currency = ? AND ${SPEND_ROWS}${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
                     THEN ${SPEND_AMOUNT} ELSE 0 END) AS spent
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.date <= ? OR substr(t.date, 1, 7) > ?
     GROUP BY month
     ORDER BY month DESC`,
    [currency, today, today.slice(0, 7)]
  );
  return rows
    .filter((r) => /^\d{4}-\d{2}$/.test(r.month))
    .map((r) => ({ month: r.month, count: r.count, spentMinor: r.spent ?? 0 }));
}

/** Previous-period totals for PDF comparisons, without materializing its ledger entries. */
export async function readExportComparison(
  currency: string,
  range: { from: string; to: string },
  excludeSensitive = false
) {
  const db = await getDb();
  const totals = await db.getFirstAsync<{ count: number; spent: number; income: number }>(
    `SELECT COUNT(*) AS count,
       SUM(CASE WHEN ${SPEND_ROWS} THEN ${SPEND_AMOUNT} ELSE 0 END) AS spent,
       SUM(CASE WHEN ${INCOME_ROWS} THEN t.amount_minor ELSE 0 END) AS income
     FROM transactions t LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.date BETWEEN ? AND ? AND COALESCE(a.currency, ?) = ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}`,
    [range.from, range.to, currency, currency]
  );
  return totals?.count ? { spentMinor: Math.max(0, totals.spent), incomeMinor: totals.income } : null;
}

/** What the picker says about a range that isn't made of whole months, counted as listEntryMonths counts a month. */
export async function readRangePreview(
  currency: string,
  range: { from: string; to: string },
  excludeSensitive = false
): Promise<{ count: number; spentMinor: number }> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number; spent: number | null }>(
    `SELECT COUNT(*) AS count,
            SUM(CASE WHEN a.currency = ? AND ${SPEND_ROWS}${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
                     THEN ${SPEND_AMOUNT} ELSE 0 END) AS spent
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.date BETWEEN ? AND ?`,
    [currency, range.from, countedRange({ start: range.from, end: range.to }).end]
  );
  return { count: row?.count ?? 0, spentMinor: Math.max(0, row?.spent ?? 0) };
}
