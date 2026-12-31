import { countedRange } from './countedRange';
import { BudgetRow } from './rows';
import { getDb, AppDb } from './client';
import { getDefaultCurrency } from './settings';
import { Budget } from '@/types';
import { SPEND_ROWS, SPEND_AMOUNT } from './spendSql';
import { cachedRead } from './readCache';

/** Reading budgets: a month's progress and last month's lapsed ones. Kept apart from the writes in ./budgets, which refresh reminders that read these. */

// Hide the whole family, including archived children: current spend and rollover can contain their history.
// Filtering only individual spending rows would expose partial, misleading budget/remaining figures.
const PUBLIC_BUDGET_FAMILY = `NOT EXISTS (
  SELECT 1 FROM categories private_category
  WHERE (private_category.id = COALESCE(c.parent_id, c.id)
    OR private_category.parent_id = COALESCE(c.parent_id, c.id))
    AND private_category.is_sensitive = 1
)`;

/**
 * One row per (category, month), so changing a limit never rewrites history. A new month starts with the last one's
 * budgets (`carryBudgetsForward` in ./budgetCarry, once per month). `listLapsedBudgets` still offers "continue?" for the
 * month an older install was updated in, where some had already been left out.
 */

/** The month budgets were last carried into, "YYYY-MM", or "YYYY-MM:offer" when that month was already set up by hand. */
export const BUDGETS_CARRIED_KEY = 'budgets_carried_month';

export function rowToBudget(row: BudgetRow): Budget {
  return {
    id: row.id,
    categoryId: row.category_id,
    periodMonth: row.period_month,
    limitAmountMinor: row.limit_amount_minor,
    rollover: !!row.rollover,
    movedMinor: row.moved_minor ?? 0,
  };
}

/** "YYYY-MM" for a date's local calendar month — the exact key `budgets.period_month` is stored under. */
export function periodMonthOf(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function previousPeriodMonth(periodMonth: string): string {
  const [y, m] = periodMonth.split('-').map(Number);
  return periodMonthOf(new Date(y, m - 2, 1));
}

/** The calendar-month date range a `period_month` string covers, for querying that month's spend. */
function monthRange(periodMonth: string): { start: string; end: string } {
  const [y, m] = periodMonth.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return { start: `${periodMonth}-01`, end: `${periodMonth}-${String(lastDay).padStart(2, '0')}` };
}

/** One entry of a month's spending: what it adds (a refund takes away), its own category and that one's parent. */
interface SpendEntry {
  id: string;
  parent: string | null;
  date: string;
  amount: number;
}

/**
 * A month's same-currency spending entries, read once for every budget at once (not one query per budget, each
 * waiting its turn in the database queue). Returns the entries a budget on a category counts: a top-level category
 * also takes its subcategories' (as getRangeComparison); a subcategory is exact-match.
 */
async function spendEntriesByCategory(
  db: AppDb,
  currency: string,
  range: { start: string; end: string }
): Promise<(categoryId: string) => SpendEntry[]> {
  const rows = await db.getAllAsync<SpendEntry>(
    `SELECT t.category_id AS id, c.parent_id AS parent, t.date AS date, ${SPEND_AMOUNT} AS amount
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     JOIN categories c ON c.id = t.category_id
     WHERE ${SPEND_ROWS} AND a.currency = ? AND t.date >= ? AND t.date <= ?
     ORDER BY t.date`,
    [currency, range.start, range.end]
  );
  const entries = new Map<string, SpendEntry[]>();
  const add = (categoryId: string, row: SpendEntry) => {
    const list = entries.get(categoryId);
    if (list) list.push(row);
    else entries.set(categoryId, [row]);
  };
  for (const row of rows) {
    add(row.id, row);
    if (row.parent) add(row.parent, row);
  }
  return (categoryId) => entries.get(categoryId) ?? [];
}

/** What a category cost: spending less money that came back as refunds, never below zero. */
const spentOf = (entries: { amount: number }[]) =>
  Math.max(
    0,
    entries.reduce((sum, e) => sum + e.amount, 0)
  );

/** The entries added up day by day. */
function byDay(entries: SpendEntry[]): { date: string; amount: number }[] {
  const days: { date: string; amount: number }[] = [];
  for (const { date, amount } of entries) {
    const last = days[days.length - 1];
    if (last?.date === date) last.amount += amount;
    else days.push({ date, amount });
  }
  return days;
}

/** The day spending passed `limitMinor` and stayed past it; null when it is not past it now. */
function passedOn(entries: SpendEntry[], limitMinor: number): string | null {
  let total = 0;
  let day: string | null = null;
  for (const e of entries) {
    total += e.amount;
    if (total <= limitMinor) day = null;
    else day ??= e.date;
  }
  return day;
}

/**
 * What each rolling budget brings into `periodMonth` from the months before it. Last month's leftover includes what
 * that month was itself brought, back to the first month of an unbroken run of rolling budgets; an overspent month
 * passes nothing on. Keyed by category.
 */
async function carriedInto(
  db: AppDb,
  currency: string,
  periodMonth: string,
  categoryIds: string[]
): Promise<Map<string, number>> {
  const carried = new Map<string, number>();
  if (categoryIds.length === 0) return carried;
  const marks = categoryIds.map(() => '?').join(', ');
  const rows = await db.getAllAsync<
    Pick<BudgetRow, 'category_id' | 'period_month' | 'limit_amount_minor' | 'rollover'>
  >(
    `SELECT category_id, period_month, limit_amount_minor, rollover FROM budgets
     WHERE period_month < ? AND category_id IN (${marks})`,
    [periodMonth, ...categoryIds]
  );
  const limits = new Map(rows.map((r) => [`${r.category_id}:${r.period_month}`, r]));
  // Each category's run of months, newest first: it ends at a missing month, or after one that does not roll over.
  const runs = new Map<string, typeof rows>();
  let first = periodMonth;
  for (const categoryId of categoryIds) {
    const run: typeof rows = [];
    let month = previousPeriodMonth(periodMonth);
    for (let row = limits.get(`${categoryId}:${month}`); row; row = limits.get(`${categoryId}:${month}`)) {
      run.push(row);
      if (month < first) first = month;
      if (!row.rollover) break;
      month = previousPeriodMonth(month);
    }
    if (run.length > 0) runs.set(categoryId, run);
  }
  if (runs.size === 0) return carried;
  const spend = await db.getAllAsync<{ id: string; parent: string | null; month: string; amount: number }>(
    `SELECT t.category_id AS id, c.parent_id AS parent, substr(t.date, 1, 7) AS month, SUM(${SPEND_AMOUNT}) AS amount
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     JOIN categories c ON c.id = t.category_id
     WHERE ${SPEND_ROWS} AND a.currency = ? AND t.date >= ? AND t.date < ?
     GROUP BY t.category_id, month`,
    [currency, `${first}-01`, `${periodMonth}-01`]
  );
  const totals = new Map<string, number>();
  for (const row of spend)
    for (const id of row.parent ? [row.id, row.parent] : [row.id])
      totals.set(`${id}:${row.month}`, (totals.get(`${id}:${row.month}`) ?? 0) + row.amount);
  for (const [categoryId, run] of runs) {
    let carry = 0;
    for (const row of [...run].reverse()) {
      const spent = Math.max(0, totals.get(`${categoryId}:${row.period_month}`) ?? 0);
      carry = Math.max(0, row.limit_amount_minor + (row.rollover ? carry : 0) - spent);
    }
    carried.set(categoryId, carry);
  }
  return carried;
}

/** An entry this share of the limit or more is a one-off (a bill, a big purchase), not part of the daily pace. */
const ONE_OFF_SHARE = 0.5;
/** A budget used up by an entry this share of its limit is a bill that has been paid (rent). */
const BILL_SHARE = 0.9;

export interface BudgetProgress {
  budget: Budget;
  categoryName: string;
  /** The parent's name when the budget is on a subcategory, so same-named subcategories can be told apart. */
  parentName?: string | null;
  parentCategoryId?: string | null;
  categoryIcon: string;
  categoryColor: string;
  spentMinor: number;
  /** `limitAmountMinor`, plus what earlier months left unspent when `rollover` is on. */
  effectiveLimitMinor: number;
  remainingMinor: number;
  /** 0-100+, deliberately uncapped — the caller decides how to clamp a bar vs. how it labels "over budget". */
  percentUsed: number;
  overBudget: boolean;
  /** Spending that sets the pace: without one-off entries, which would otherwise count again for every day left. */
  everydaySpentMinor?: number;
  /** The day one entry paid the whole budget (rent), when that is what used it up. */
  paidOn?: string | null;
  /** The day spending went past the limit, when it is past it. */
  overSince?: string | null;
  /** Every entry behind `spentMinor`, refunds included. */
  entryCount?: number;
  /** What each day of the month added (a refund takes away), oldest first; days with nothing are left out. */
  spentByDay?: { date: string; amount: number }[];
}

/**
 * Every budget for one month, spend computed live, most-urgent (closest to or over its limit) first.
 * `excludeSensitive` leaves out any budget whose category family contains a sensitive category.
 */
export function listBudgetsForMonth(
  periodMonth: string = periodMonthOf(),
  excludeSensitive = false
): Promise<BudgetProgress[]> {
  // Home and its Needs you list both ask for this month's; computed once per change.
  return cachedRead(`budgets:${periodMonth}:${excludeSensitive}`, () =>
    readBudgetsForMonth(periodMonth, excludeSensitive)
  );
}

async function readBudgetsForMonth(
  periodMonth: string,
  excludeSensitive: boolean
): Promise<BudgetProgress[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const rows = await db.getAllAsync<
    BudgetRow & {
      category_name: string;
      parent_name: string | null;
      parent_category_id: string | null;
      category_icon: string;
      category_color: string;
    }
  >(
    `SELECT b.*, c.name as category_name, c.parent_id as parent_category_id, pc.name as parent_name, c.icon as category_icon, c.color as category_color
     FROM budgets b JOIN categories c ON c.id = b.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     WHERE b.period_month = ?${excludeSensitive ? ` AND ${PUBLIC_BUDGET_FAMILY}` : ''}
     ORDER BY c.name COLLATE NOCASE ASC`,
    [periodMonth]
  );

  if (rows.length === 0) return [];
  const entriesIn = await spendEntriesByCategory(db, currency, countedRange(monthRange(periodMonth)));
  const carried = await carriedInto(
    db,
    currency,
    periodMonth,
    rows.filter((r) => r.rollover).map((r) => r.category_id)
  );

  const result = rows.map((row): BudgetProgress => {
    const budget = rowToBudget(row);
    const entries = entriesIn(budget.categoryId);
    const spentMinor = spentOf(entries);
    const effectiveLimitMinor = budget.limitAmountMinor + (carried.get(budget.categoryId) ?? 0);
    const everyday = entries.filter((e) => e.amount < effectiveLimitMinor * ONE_OFF_SHARE);
    const bill =
      spentMinor === effectiveLimitMinor
        ? entries.find((e) => e.amount >= effectiveLimitMinor * BILL_SHARE)
        : undefined;

    return {
      budget,
      categoryName: row.category_name,
      parentName: row.parent_name,
      parentCategoryId: row.parent_category_id,
      categoryIcon: row.category_icon,
      categoryColor: row.category_color,
      spentMinor,
      effectiveLimitMinor,
      remainingMinor: effectiveLimitMinor - spentMinor,
      percentUsed: effectiveLimitMinor > 0 ? (spentMinor / effectiveLimitMinor) * 100 : 0,
      overBudget: spentMinor > effectiveLimitMinor,
      everydaySpentMinor: spentOf(everyday),
      paidOn: bill?.date ?? null,
      overSince: passedOn(entries, effectiveLimitMinor),
      entryCount: entries.length,
      spentByDay: byDay(entries),
    };
  });

  return result.sort((a, b) => b.percentUsed - a.percentUsed);
}

export interface LapsedBudget {
  categoryId: string;
  categoryName: string;
  parentName?: string | null;
  categoryIcon: string;
  categoryColor: string;
  limitAmountMinor: number;
  rollover: boolean;
}

/** Categories that had a budget last month but don't have one yet for `periodMonth` — the "continue?" prompt. */
export async function listLapsedBudgets(
  periodMonth: string = periodMonthOf(),
  excludeSensitive = false
): Promise<LapsedBudget[]> {
  const db = await getDb();
  // Carried over already: one that is missing now was deleted, so it is not offered again.
  const carried = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    BUDGETS_CARRIED_KEY,
  ]);
  if (carried?.value === periodMonth) return [];
  const prevMonth = previousPeriodMonth(periodMonth);
  const rows = await db.getAllAsync<
    Pick<BudgetRow, 'category_id' | 'limit_amount_minor' | 'rollover' | 'moved_minor'> & {
      category_name: string;
      parent_name: string | null;
      category_icon: string;
      category_color: string;
    }
  >(
    `SELECT b.category_id, b.limit_amount_minor, b.rollover, b.moved_minor,
            c.name as category_name, pc.name as parent_name, c.icon as category_icon, c.color as category_color
     FROM budgets b JOIN categories c ON c.id = b.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     WHERE b.period_month = ? AND c.archived = 0${excludeSensitive ? ` AND ${PUBLIC_BUDGET_FAMILY}` : ''}
       AND NOT EXISTS (SELECT 1 FROM budgets b2 WHERE b2.category_id = b.category_id AND b2.period_month = ?)
     ORDER BY c.name COLLATE NOCASE ASC`,
    [prevMonth, periodMonth]
  );
  return rows.map((r) => ({
    categoryId: r.category_id,
    categoryName: r.category_name,
    parentName: r.parent_name,
    categoryIcon: r.category_icon,
    categoryColor: r.category_color,
    // Covering another budget was for that month only.
    limitAmountMinor: r.limit_amount_minor - (r.moved_minor ?? 0),
    rollover: !!r.rollover,
  }));
}

export type BudgetNudgeLevel = 'near' | 'over';
/** A budget at or past this share of its limit gets one "getting close" notification. */
export const BUDGET_NUDGE_PCT = 80;
/** How a budget's notification is remembered as sent (`budget_nudges_sent` in settings). */
export const budgetNudgeKey = (budgetId: string, periodMonth: string, level: BudgetNudgeLevel) =>
  `${budgetId}:${periodMonth}:${level}`;

/**
 * Which budget notification is due, given those already sent this month: one past BUDGET_NUDGE_PCT, one when
 * over, each at most once per budget per month.
 */
export function dueBudgetNudge(
  progress: { overBudget: boolean; percentUsed: number },
  sent: { near: boolean; over: boolean }
): BudgetNudgeLevel | null {
  if (progress.overBudget) return sent.over ? null : 'over';
  if (progress.percentUsed >= BUDGET_NUDGE_PCT) return sent.near ? null : 'near';
  return null;
}
