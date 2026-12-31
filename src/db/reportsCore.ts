import { getDb } from './client';
import type { AppDb } from './dbTypes';
import { toLocalIsoDate } from '@/lib/date';
import { countedRange } from './countedRange';
import { cachedRead } from './readCache';
import { getDefaultCurrency } from './settings';
import type { DateRange } from '@/types';
import { getOlderMoneyUsedBefore } from './setAside';
import {
  SPEND_ROWS,
  SPEND_AMOUNT,
  INCOME_ROWS,
  PUBLIC_CATEGORY_FAMILY,
  rowsOf,
  amountOf,
  inPrivateFamily,
} from './spendSql';

type ReportPeriod = 'day' | 'week' | 'month' | 'year';

const toIso = toLocalIsoDate;

function startOfWeek(d: Date): Date {
  const copy = new Date(d);
  const day = copy.getDay(); // 0 = Sunday
  copy.setDate(copy.getDate() - day);
  return copy;
}

/** Current period range, and the equivalent prior period for comparison. */
export function getPeriodRanges(
  period: ReportPeriod,
  reference: Date = new Date()
): {
  current: DateRange;
  previous: DateRange;
} {
  const ref = new Date(reference);

  if (period === 'day') {
    const cur = toIso(ref);
    const prev = new Date(ref);
    prev.setDate(prev.getDate() - 1);
    return { current: { start: cur, end: cur }, previous: { start: toIso(prev), end: toIso(prev) } };
  }

  if (period === 'week') {
    const curStart = startOfWeek(ref);
    const curEnd = new Date(curStart);
    curEnd.setDate(curEnd.getDate() + 6);
    const prevStart = new Date(curStart);
    prevStart.setDate(prevStart.getDate() - 7);
    const prevEnd = new Date(curEnd);
    prevEnd.setDate(prevEnd.getDate() - 7);
    return {
      current: { start: toIso(curStart), end: toIso(curEnd) },
      previous: { start: toIso(prevStart), end: toIso(prevEnd) },
    };
  }

  if (period === 'month') {
    const curStart = new Date(ref.getFullYear(), ref.getMonth(), 1);
    const curEnd = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
    const prevStart = new Date(ref.getFullYear(), ref.getMonth() - 1, 1);
    const prevEnd = new Date(ref.getFullYear(), ref.getMonth(), 0);
    return {
      current: { start: toIso(curStart), end: toIso(curEnd) },
      previous: { start: toIso(prevStart), end: toIso(prevEnd) },
    };
  }

  // year
  const curStart = new Date(ref.getFullYear(), 0, 1);
  const curEnd = new Date(ref.getFullYear(), 11, 31);
  const prevStart = new Date(ref.getFullYear() - 1, 0, 1);
  const prevEnd = new Date(ref.getFullYear() - 1, 11, 31);
  return {
    current: { start: toIso(curStart), end: toIso(curEnd) },
    previous: { start: toIso(prevStart), end: toIso(prevEnd) },
  };
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  totalMinor: number;
  /** True if this row has subcategories whose spend was rolled up into totalMinor — the Reports screen uses this to offer a drill-down into the split. */
  hasSubcategories: boolean;
  /** True if this row itself, or any subcategory of it (with entries in the period or not), is flagged "hide savings & investment amounts" — the Reports screen masks totalMinor when the global privacy toggle is also on. */
  isSensitive: boolean;
  /** How many entries make up totalMinor. Filled by getSubcategoryBreakdown (a category page's split). */
  count?: number;
}

export interface PeriodSummary {
  incomeMinor: number;
  expenseMinor: number;
  // Preserve refunds above the zero spending floor for breakdowns and privacy filtering.
  excessRefundMinor?: number;
  sensitiveRefundMinor?: number;
  // income - expense - savingsContributionMinor: money already moved into savings no longer counts as
  // "surplus" (it's been acted on); withdrawing from savings goes negative, adding back to net.
  netMinor: number;
  savingsContributionMinor: number; // net money moved into savings-type accounts
  categoryBreakdown: CategoryBreakdownItem[];
  /** Where money came in, rolled up the same way — Reports' Income view. */
  incomeBreakdown: CategoryBreakdownItem[];
}

/**
 * Every aggregate here joins `accounts` and filters to the default currency: transactions carry no currency,
 * so summing across currencies would add face values; other-currency accounts work individually, just not here.
 */
export function getPeriodSummary(period: DateRange): Promise<PeriodSummary> {
  const range = countedRange(period);
  // Home reads the month alone, then its Needs you list, Activity and Reports read it against the month before.
  return cachedRead(`periodSummary:${range.start}:${range.end}`, () => loadPeriodSummary(range));
}

async function loadPeriodSummary(range: DateRange): Promise<PeriodSummary> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  // The amounts and the category breakdown used for privacy must describe the same ledger state.
  return db.exclusiveAsync((connection) => readPeriodSummary(connection, range, currency), {
    readOnly: true,
  });
}

async function readSavingsContribution(db: AppDb, range: DateRange, currency: string): Promise<number> {
  const savingsIn = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(t.amount_minor) as total FROM transactions t
     JOIN accounts a ON a.id = t.to_account_id
     WHERE t.type = 'transfer' AND a.type = 'savings' AND a.currency = ? AND t.date >= ? AND t.date <= ?`,
    [currency, range.start, range.end]
  );
  const savingsOut = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(t.amount_minor) as total FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.type = 'transfer' AND a.type = 'savings' AND a.currency = ? AND t.date >= ? AND t.date <= ?`,
    [currency, range.start, range.end]
  );
  return (savingsIn?.total ?? 0) - (savingsOut?.total ?? 0);
}

async function readPeriodSummary(db: AppDb, range: DateRange, currency: string): Promise<PeriodSummary> {
  const income = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(t.amount_minor) as total FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE ${INCOME_ROWS} AND a.currency = ? AND t.date >= ? AND t.date <= ?`,
    [currency, range.start, range.end]
  );
  const expense = await db.getFirstAsync<{ total: number | null }>(
    // Spending less whatever came back as refunds.
    `SELECT SUM(${SPEND_AMOUNT}) as total FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE ${SPEND_ROWS} AND a.currency = ? AND t.date >= ? AND t.date <= ?`,
    [currency, range.start, range.end]
  );

  const savingsContributionMinor = await readSavingsContribution(db, range, currency);

  // Rolled up to the top-level category: subcategory spend folds into its parent's row, not its own slice.
  // `hasSubcategories` says whether the row can be drilled into via getSubcategoryBreakdown.
  const breakdownOf = (type: 'expense' | 'income') =>
    db.getAllAsync<{
      categoryId: string;
      name: string;
      color: string;
      total: number;
      hasSubcategories: number;
      isSensitive: number;
    }>(
      `SELECT top.id as categoryId, top.name as name, top.color as color, SUM(${amountOf(type)}) as total,
         EXISTS(SELECT 1 FROM categories ch WHERE ch.parent_id = top.id AND ch.archived = 0) as hasSubcategories,
         ${inPrivateFamily('top.id')} as isSensitive
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       JOIN categories top ON top.id = COALESCE(c.parent_id, c.id)
       JOIN accounts a ON a.id = t.account_id
       WHERE ${rowsOf(type)} AND a.currency = ? AND t.date >= ? AND t.date <= ?
       GROUP BY top.id
       HAVING total <> 0
       ORDER BY total DESC`,
      [currency, range.start, range.end]
    );
  const breakdown = await breakdownOf('expense');
  const incomeRows = await breakdownOf('income');
  const toItem = (r: {
    categoryId: string;
    name: string;
    color: string;
    total: number;
    hasSubcategories: number;
    isSensitive: number;
  }): CategoryBreakdownItem => ({
    categoryId: r.categoryId,
    name: r.name,
    color: r.color,
    totalMinor: r.total,
    hasSubcategories: !!r.hasSubcategories,
    isSensitive: !!r.isSensitive,
  });

  // Refunds bigger than a period's spending leave it at zero, never below.
  const expenseMinor = Math.max(0, expense?.total ?? 0);
  const excessRefundMinor = Math.max(0, -(expense?.total ?? 0));
  const sensitiveRefundMinor = breakdown.reduce(
    (sum, row) => (row.isSensitive && row.total < 0 ? sum - row.total : sum),
    0
  );
  return {
    incomeMinor: income?.total ?? 0,
    expenseMinor,
    ...(excessRefundMinor ? { excessRefundMinor } : {}),
    ...(sensitiveRefundMinor ? { sensitiveRefundMinor } : {}),
    netMinor: (income?.total ?? 0) - expenseMinor - savingsContributionMinor,
    savingsContributionMinor,
    categoryBreakdown: breakdown.filter((r) => r.total > 0).map(toItem),
    incomeBreakdown: incomeRows.map(toItem),
  };
}

/**
 * Leftover from everything before `before` (YYYY-MM-DD): income − spending − savings moved, as in a period's
 * free-to-use, so it rolls forward. Negative if over. Default currency; `excludeSensitive` omits savings.
 * Savings that came from money you had before Yume take nothing from it (see setAside.ts); `before` starts a month.
 */
export async function getCarryInMinor(before: string, excludeSensitive = false): Promise<number> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  // Every step to another month on Home waits for this sum over the whole ledger, so it goes account by account through
  // the covering index on account and type (the plus keeps SQLite off the date index, which would look up every row).
  // Income less spending is income and refunds in, expenses out. Leaving private families out needs each entry's
  // category, which only the index by date holds.
  const flow = `SUM(CASE WHEN t.type = 'expense' THEN -t.amount_minor ELSE t.amount_minor END)`;
  const kept = excludeSensitive
    ? `SELECT ${flow} FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE t.type IN ('income', 'expense') AND a.currency = ? AND t.date < ? AND ${PUBLIC_CATEGORY_FAMILY}`
    : `SELECT SUM((SELECT ${flow} FROM transactions t
         WHERE t.account_id = a.id AND t.type IN ('income', 'expense') AND +t.date < ?))
       FROM accounts a WHERE a.currency = ?`;
  const row = await db.getFirstAsync<{ kept: number | null; saved: number | null }>(
    `SELECT (${kept}) AS kept,
       (SELECT SUM(
          COALESCE((SELECT SUM(t.amount_minor) FROM transactions t
            WHERE t.to_account_id = a.id AND t.type = 'transfer' AND +t.date < ?), 0)
          - COALESCE((SELECT SUM(t.amount_minor) FROM transactions t
            WHERE t.account_id = a.id AND t.type = 'transfer' AND +t.date < ?), 0))
        FROM accounts a WHERE a.type = 'savings' AND a.currency = ?) AS saved`,
    [...(excludeSensitive ? [currency, before] : [before, currency]), before, before, currency]
  );
  return (row?.kept ?? 0) - (row?.saved ?? 0) + (await getOlderMoneyUsedBefore(before, excludeSensitive));
}
