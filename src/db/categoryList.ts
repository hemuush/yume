import { getDb } from './client';
import { cachedRows } from './readCache';
import { countedRange } from './countedRange';
import { getDefaultCurrency } from './settings';
import { amountOf, rowsOf } from './spendSql';
import { CategoryRow } from './rows';
import { Category, DateRange } from '@/types';

// Read side of categories, apart from categories.ts: the alert builder needs the list, while the writes need the
// notification scheduler that builds those alerts.
/**
 * Every category query reads through this: the row plus its parent's "hide with amounts" flag, which a
 * subcategory inherits.
 */
export const CATEGORY_SELECT = `SELECT c.*, COALESCE(p.is_sensitive, 0) AS parent_is_sensitive
  FROM categories c LEFT JOIN categories p ON p.id = c.parent_id`;

export function rowToCategory(row: CategoryRow & { parent_is_sensitive?: number }): Category {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    parentId: row.parent_id,
    icon: row.icon,
    color: row.color,
    archived: !!row.archived,
    sortOrder: row.sort_order,
    isSensitive: !!row.is_sensitive || !!row.parent_is_sensitive,
    ownIsSensitive: !!row.is_sensitive,
    isSystem: !!row.is_system,
  };
}

/**
 * Every category A to Z by name, ignoring case: the order all pickers, filters and lists use.
 * Not `sort_order`: it's only the seed order, and new categories all get 0.
 */
export async function listCategories(includeArchived = false): Promise<Category[]> {
  // One shared read serves both lists: nearly every screen asks for one of them.
  const all = await cachedRows('categories', async () => {
    const db = await getDb();
    const rows = await db.getAllAsync<CategoryRow & { parent_is_sensitive: number }>(
      `${CATEGORY_SELECT} ORDER BY c.name COLLATE NOCASE ASC, c.id ASC`
    );
    return rows.map(rowToCategory);
  });
  return includeArchived ? all : all.filter((category) => !category.archived);
}

/**
 * How many entries each category has (a subcategory's count is its own; a parent's counts only entries filed
 * straight under it). Archived ones included, so "Unused" is only said of a category nothing was ever filed under.
 */
export async function getCategoryUseCounts(): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ category_id: string; n: number }>(
    'SELECT category_id, COUNT(*) AS n FROM transactions WHERE category_id IS NOT NULL GROUP BY category_id'
  );
  return new Map(rows.map((r) => [r.category_id, r.n]));
}

/**
 * What each category took in the period, by its own id (a parent's subcategories are added by the caller): spending
 * net of refunds for an expense category, money in for an income one. Default currency, as Reports.
 */
export async function getCategoryTotals(period: DateRange): Promise<Map<string, number>> {
  const range = countedRange(period);
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const rows = await db.getAllAsync<{ id: string; total: number }>(
    `SELECT c.id AS id, SUM(CASE WHEN c.kind = 'expense' THEN ${amountOf('expense')} ELSE ${amountOf('income')} END) AS total
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     JOIN accounts a ON a.id = t.account_id
     WHERE (CASE WHEN c.kind = 'expense' THEN ${rowsOf('expense')} ELSE ${rowsOf('income')} END)
       AND a.currency = ? AND t.date >= ? AND t.date <= ?
     GROUP BY c.id`,
    [currency, range.start, range.end]
  );
  return new Map(rows.map((r) => [r.id, r.total]));
}
