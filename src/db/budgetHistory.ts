import { cachedRead } from './readCache';
import { getDb } from './client';
import { getDefaultCurrency } from './settings';
import { PUBLIC_CATEGORY_FAMILY, SPEND_AMOUNT, SPEND_ROWS } from './spendSql';

/** One category's spending in one month, its own entries only (a parent's subcategories are rows of their own). */
export interface MonthlySpend {
  categoryId: string;
  parentId: string | null;
  /** "YYYY-MM" */
  month: string;
  totalMinor: number;
}

/**
 * Spending per category and month from `fromMonth` to `toMonth`, in one grouped query. Leaves out the categories the
 * app files itself (loan EMIs, fees, Friends & Family): they are not something a budget is set for.
 */
export function listMonthlySpend(
  fromMonth: string,
  toMonth: string,
  excludeSensitive = false
): Promise<MonthlySpend[]> {
  return cachedRead(`budget-history:${fromMonth}:${toMonth}:${excludeSensitive}`, async () => {
    const db = await getDb();
    const currency = await getDefaultCurrency();
    return db.getAllAsync<MonthlySpend>(
      `SELECT t.category_id AS categoryId, c.parent_id AS parentId, substr(t.date, 1, 7) AS month,
              SUM(${SPEND_AMOUNT}) AS totalMinor
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       JOIN categories c ON c.id = t.category_id
       WHERE ${SPEND_ROWS} AND a.currency = ? AND c.is_system = 0 AND t.date >= ? AND t.date <= ?
         ${excludeSensitive ? `AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
       GROUP BY t.category_id, month
       ORDER BY t.category_id, month`,
      [currency, `${fromMonth}-01`, `${toMonth}-31`]
    );
  });
}
