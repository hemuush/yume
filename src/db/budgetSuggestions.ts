import { getDb } from './client';
import { getDefaultCurrency } from './settings';
import { PUBLIC_CATEGORY_FAMILY, SPEND_AMOUNT, SPEND_ROWS } from './spendSql';
import type { LapsedBudget } from './budgetList';

/** How many categories an empty Budgets page offers. */
const MOST = 3;

/** A round limit just above what was spent: to the next 500 for large sums, 100 or 10 for smaller ones. */
export function suggestedLimit(spentMinor: number): number {
  const major = spentMinor / 100;
  const step = major >= 2000 ? 500 : major >= 200 ? 100 : 10;
  return Math.ceil(major / step) * step * 100;
}

export interface BudgetSuggestion extends LapsedBudget {
  /** What last month's spending in it came to. */
  spentMinor: number;
}

/**
 * The expense categories that cost the most last month, subcategories counted into their parent, each with a limit
 * to start from. Leaves out archived and built-in categories, and private families when amounts are hidden.
 */
export async function listBudgetSuggestions(
  periodMonth: string,
  excludeSensitive = false
): Promise<BudgetSuggestion[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const [year, month] = periodMonth.split('-').map(Number);
  const last = new Date(year, month - 1, 0);
  const prefix = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}`;
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    icon: string;
    color: string;
    spent: number;
  }>(
    `SELECT p.id AS id, p.name AS name, p.icon AS icon, p.color AS color, SUM(${SPEND_AMOUNT}) AS spent
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     JOIN categories c ON c.id = t.category_id
     JOIN categories p ON p.id = COALESCE(c.parent_id, c.id)
     WHERE ${SPEND_ROWS} AND a.currency = ? AND t.date >= ? AND t.date <= ?
       AND p.kind = 'expense' AND p.archived = 0 AND p.is_system = 0
       ${excludeSensitive ? `AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
     GROUP BY p.id
     HAVING SUM(${SPEND_AMOUNT}) > 0
     ORDER BY spent DESC, p.name COLLATE NOCASE ASC
     LIMIT ${MOST}`,
    [currency, `${prefix}-01`, `${prefix}-${String(last.getDate()).padStart(2, '0')}`]
  );
  return rows.map((r) => ({
    categoryId: r.id,
    categoryName: r.name,
    categoryIcon: r.icon,
    categoryColor: r.color,
    limitAmountMinor: suggestedLimit(r.spent),
    rollover: false,
    spentMinor: r.spent,
  }));
}
