import { getDb } from './client';
import { handEnteredSql } from './handEntry';
import { countedRange } from './countedRange';
import { toLocalIsoDate, addDaysToIsoDate, isoDatesInRange, dayOfIsoDate } from '@/lib/date';
import { runsBetween } from '@/lib/recurrence';
import { FIXED_CATEGORY_NAMES } from '@/lib/fixedCategory';
import { cachedRead } from './readCache';
import { ledgerFlowSql } from './valuationSql';
import { rangeDays } from '@/lib/period';
import { getDefaultCurrency } from './settings';
import type { Account, DateRange, RecurrenceFrequency } from '@/types';
import {
  SPEND_ROWS,
  SPEND_AMOUNT,
  PUBLIC_CATEGORY_FAMILY,
  rowsOf,
  amountOf,
  countOf,
  sensitiveOf,
  inPrivateFamily,
} from './spendSql';

import {
  getPeriodSummary,
  getPeriodRanges,
  type CategoryBreakdownItem,
  type PeriodSummary,
} from './reportsCore';

// The period summaries and the trend series live in their own files; everything is still exported from here.
export * from './reportsCore';
export * from './reportTrends';
export { getOlderMoney, type OlderMoney } from './setAside';

type ReportPeriod = 'day' | 'week' | 'month' | 'year';

const toIso = toLocalIsoDate;

/**
 * The split behind one rolled-up category row: one entry per subcategory plus "Other <name>" for spend tagged
 * directly to the parent itself. Powers the drill-down when `hasSubcategories` is true.
 */
export async function getSubcategoryBreakdown(
  parentCategoryId: string,
  period: DateRange,
  kind: 'expense' | 'income' = 'expense'
): Promise<CategoryBreakdownItem[]> {
  const range = countedRange(period);
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const parent = await db.getFirstAsync<{ name: string; color: string }>(
    'SELECT name, color FROM categories WHERE id = ?',
    [parentCategoryId]
  );
  const rows = await db.getAllAsync<{
    categoryId: string;
    name: string;
    color: string;
    total: number;
    count: number;
    isSensitive: number;
  }>(
    `SELECT c.id as categoryId, c.name as name, c.color as color, SUM(${amountOf(kind)}) as total,
       ${countOf(kind)} as count, ${sensitiveOf('c')} as isSensitive
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     JOIN accounts a ON a.id = t.account_id
     WHERE ${rowsOf(kind)} AND a.currency = ? AND t.date >= ? AND t.date <= ?
       AND (c.id = ? OR c.parent_id = ?)
     GROUP BY c.id
     HAVING total > 0
     ORDER BY total DESC`,
    [currency, range.start, range.end, parentCategoryId, parentCategoryId]
  );
  return rows.map((r) => ({
    categoryId: r.categoryId,
    name: r.categoryId === parentCategoryId ? `Other ${parent?.name ?? r.name}` : r.name,
    color: r.color,
    totalMinor: r.total,
    hasSubcategories: false,
    isSensitive: !!r.isSensitive,
    count: r.count,
  }));
}

/** One account's share of a period's spending (or income): its total and the categories behind it. */
export interface AccountBreakdownItem {
  accountId: string;
  name: string;
  type: Account['type'];
  totalMinor: number;
  /** The account's biggest top-level categories (at most three), largest first. */
  topCategories: CategoryBreakdownItem[];
}

const ACCOUNT_TOP_CATEGORIES = 3;

/**
 * Where a period's spending (or income) went by account: largest first, each with its top 3 categories
 * (subcategories rolled up). Default currency, refunds off; `excludeSensitive` drops savings/investments.
 */
export async function getAccountBreakdown(
  period: DateRange,
  kind: 'expense' | 'income' = 'expense',
  excludeSensitive = false
): Promise<AccountBreakdownItem[]> {
  const range = countedRange(period);
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const clean = excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : '';
  const where = `${rowsOf(kind)} AND a.currency = ? AND t.date >= ? AND t.date <= ?${clean}`;
  const args = [currency, range.start, range.end];

  const accounts = await db.getAllAsync<{ id: string; name: string; type: Account['type']; total: number }>(
    `SELECT a.id as id, a.name as name, a.type as type, SUM(${amountOf(kind)}) as total
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE ${where}
     GROUP BY a.id
     HAVING total > 0
     ORDER BY total DESC, a.name`,
    args
  );
  if (accounts.length === 0) return [];

  const cats = await db.getAllAsync<{
    accountId: string;
    categoryId: string;
    name: string;
    color: string;
    total: number;
    isSensitive: number;
  }>(
    `SELECT t.account_id as accountId, top.id as categoryId, top.name as name, top.color as color,
       SUM(${amountOf(kind)}) as total, ${inPrivateFamily('top.id')} as isSensitive
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     JOIN categories top ON top.id = COALESCE(c.parent_id, c.id)
     JOIN accounts a ON a.id = t.account_id
     WHERE ${where}
     GROUP BY t.account_id, top.id
     HAVING total > 0
     ORDER BY total DESC, top.name`,
    args
  );
  const byAccount = new Map<string, CategoryBreakdownItem[]>();
  for (const r of cats) {
    const list = byAccount.get(r.accountId) ?? [];
    if (list.length >= ACCOUNT_TOP_CATEGORIES) continue;
    list.push({
      categoryId: r.categoryId,
      name: r.name,
      color: r.color,
      totalMinor: r.total,
      hasSubcategories: false,
      isSensitive: !!r.isSensitive,
    });
    byAccount.set(r.accountId, list);
  }
  return accounts.map((a) => ({
    accountId: a.id,
    name: a.name,
    type: a.type,
    totalMinor: a.total,
    topCategories: byAccount.get(a.id) ?? [],
  }));
}

/** One single entry among a period's biggest. */
export interface LargestExpense {
  id: string;
  date: string;
  amountMinor: number;
  categoryId: string | null;
  note: string;
}

/**
 * The period's biggest single expenses, largest first (ties: later date). Gross amounts: a refund is its own
 * row and doesn't shrink its entry.
 */
export async function getLargestExpenses(
  range: DateRange,
  limit = 5,
  excludeSensitive = false,
  /** Leave bills out, as "everyday spend" does: fixed categories, repeating rules and self-filed categories. */
  everydayOnly = false
): Promise<LargestExpense[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const fixed = FIXED_CATEGORY_NAMES.map(() => '?').join(', ');
  const rows = await db.getAllAsync<{
    id: string;
    date: string;
    amount: number;
    categoryId: string | null;
    note: string;
  }>(
    `SELECT t.id as id, t.date as date, t.amount_minor as amount, t.category_id as categoryId, t.note as note
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     WHERE t.type = 'expense' AND a.currency = ? AND t.date >= ? AND t.date <= ?${
       excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''
     }${
       everydayOnly
         ? ` AND IFNULL(c.is_system, 0) = 0 AND t.rule_id IS NULL
             AND IFNULL(c.name, '') NOT IN (${fixed}) AND IFNULL(pc.name, '') NOT IN (${fixed})`
         : ''
     }
     ORDER BY t.amount_minor DESC, t.date DESC, t.id
     LIMIT ?`,
    [
      currency,
      range.start,
      range.end,
      ...(everydayOnly ? [...FIXED_CATEGORY_NAMES, ...FIXED_CATEGORY_NAMES] : []),
      limit,
    ]
  );
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    amountMinor: r.amount,
    categoryId: r.categoryId,
    note: r.note,
  }));
}

export interface CategoryOverview {
  /** The period's total for the category, its subcategories included (refunds already taken off). */
  totalMinor: number;
  /** Money that came back to this category as refunds in the period; 0 for an income category. */
  refundMinor: number;
  /** What was spent before any refunds (equals `totalMinor` when there were none). */
  spentMinor: number;
  count: number;
  /** Per subcategory (the parent's own entries as "Other …"), largest first — see getSubcategoryBreakdown. */
  split: CategoryBreakdownItem[];
  /** The last `months` calendar months ending with the period's last month (this one while it runs), oldest first. */
  months: { month: string; totalMinor: number }[];
}

/**
 * Everything the category page shows for a category over a period: total, entry count, inner breakdown, monthly
 * totals. Subcategories roll up as Reports does, so the page and Reports always agree.
 */
export async function getCategoryOverview(
  categoryId: string,
  kind: 'expense' | 'income',
  period: DateRange,
  months = 6
): Promise<CategoryOverview> {
  const range = countedRange(period);
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const inCategory = `(t.category_id = ? OR t.category_id IN (SELECT id FROM categories WHERE parent_id = ?))`;

  const totals = await db.getFirstAsync<{
    total: number | null;
    count: number | null;
    refund: number | null;
    spent: number | null;
  }>(
    `SELECT SUM(${amountOf(kind)}) AS total, ${countOf(kind)} AS count,
       SUM(CASE WHEN t.type = 'income' AND t.is_refund = 1 THEN t.amount_minor ELSE 0 END) AS refund,
       SUM(CASE WHEN t.type = 'income' AND t.is_refund = 1 THEN 0 ELSE t.amount_minor END) AS spent
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE ${rowsOf(kind)} AND a.currency = ? AND t.date >= ? AND t.date <= ? AND ${inCategory}`,
    [currency, range.start, range.end, categoryId, categoryId]
  );

  // A year still running ends the bars with this month, not with the ones to come.
  const today = toIso(new Date());
  const last = range.start <= today && today < range.end ? today : range.end;
  const [y, m] = last.split('-').map(Number);
  const monthKeys = Array.from({ length: months }, (_, i) => {
    const d = new Date(y, m - 1 - (months - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  // The month still running stops at today, as the total does: entries dated later are not in either yet.
  const monthEnd = `${monthKeys[months - 1]}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const barsEnd = range.start <= today && today < monthEnd ? today : monthEnd;
  const rows = await db.getAllAsync<{ month: string; total: number }>(
    `SELECT substr(t.date, 1, 7) AS month, SUM(${amountOf(kind)}) AS total FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE ${rowsOf(kind)} AND a.currency = ? AND t.date >= ? AND t.date <= ? AND ${inCategory}
     GROUP BY month`,
    [currency, `${monthKeys[0]}-01`, barsEnd, categoryId, categoryId]
  );
  // A month whose refunds outweighed its spending shows as zero, never below.
  const byMonth = new Map(rows.map((r) => [r.month, Math.max(0, r.total)]));

  return {
    totalMinor: Math.max(0, totals?.total ?? 0),
    refundMinor: kind === 'expense' ? (totals?.refund ?? 0) : 0,
    spentMinor: totals?.spent ?? 0,
    count: totals?.count ?? 0,
    split: await getSubcategoryBreakdown(categoryId, range, kind),
    months: monthKeys.map((month) => ({ month, totalMinor: byMonth.get(month) ?? 0 })),
  };
}

/**
 * "Your usual" for a category: the average of the three months before the last one in the series, only once all
 * three had spending (fewer say too little). Null otherwise.
 */
export function usualMonthly(months: { totalMinor: number }[]): number | null {
  const before = months.slice(-4, -1);
  if (before.length < 3 || before.some((mo) => mo.totalMinor <= 0)) return null;
  return Math.round(before.reduce((sum, mo) => sum + mo.totalMinor, 0) / 3);
}

export interface DailyExpensePoint {
  date: string; // YYYY-MM-DD
  totalMinor: number;
}

/**
 * Total expense for each day with spending within `range`, in one grouped query.
 * Net reports deduct refunds; outgoing daily trackers count purchases without refilling the daily allowance.
 */
export async function getDailyExpenseTotals(
  period: DateRange,
  excludeSensitive = false,
  basis: 'net' | 'outgoing' | 'signed' = 'net'
): Promise<DailyExpensePoint[]> {
  const range = countedRange(period);
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const rows = await db.getAllAsync<{ date: string; total: number }>(
    `SELECT t.date as date, SUM(${basis === 'outgoing' ? 't.amount_minor' : SPEND_AMOUNT}) as total
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE ${basis === 'outgoing' ? "t.type = 'expense'" : SPEND_ROWS} AND a.currency = ? AND t.date >= ? AND t.date <= ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
     GROUP BY t.date`,
    [currency, range.start, range.end]
  );
  // Reports needs signed days so a refund on a later date reduces the running total.
  if (basis === 'signed') return rows.map((r) => ({ date: r.date, totalMinor: r.total }));
  // Other daily charts only show positive spending.
  return rows
    .map((r) => ({ date: r.date, totalMinor: Math.max(0, r.total) }))
    .filter((r) => r.totalMinor > 0);
}

/**
 * Today's total spend, scoped like every other spend figure (expense-type, default-currency accounts) but for
 * one day. Refunds do not refill the daily allowance. Powers Home and Garden daily progress.
 */
export async function getTodaySpend(
  today: string = toIso(new Date()),
  excludeSensitive = false
): Promise<number> {
  const totals = await getDailyExpenseTotals({ start: today, end: today }, excludeSensitive, 'outgoing');
  return totals[0]?.totalMinor ?? 0;
}

/**
 * What went out today by choice: spending typed in by hand, net of refunds, without the system categories (Loan EMI,
 * fees, Friends & Family) and without entries a repeating rule posted. Those are bills Home already set aside in what
 * is free, so counting them against the daily figure would call a bill day an overspend.
 */
export async function getTodayEverydaySpend(
  today: string = toIso(new Date()),
  excludeSensitive = false
): Promise<number> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const row = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(${SPEND_AMOUNT}) AS total FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE ${SPEND_ROWS} AND a.currency = ? AND IFNULL(c.is_system, 0) = 0 AND t.rule_id IS NULL
       AND t.date = ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}`,
    [currency, today]
  );
  return Math.max(0, row?.total ?? 0);
}

/**
 * Home's forecast inputs (lib/pace.ts): everyday spend 1st→`today` (excl. Loan EMI, fees, Friends & Family and
 * anything a repeating rule posted, so rent isn't carried over every day left)
 * plus still-due this month: unpaid non-closed borrowed-loan EMIs (late ones too, until marked paid) and active
 * recurring expenses. Default currency only.
 */
export async function getMonthPaceInputs(
  today: string = toIso(new Date()),
  excludeSensitive = false
): Promise<{ everydaySpentMinor: number; dueRestOfMonthMinor: number }> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [y, m] = today.split('-').map(Number);
  const monthEnd = `${today.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;

  const everyday = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(${SPEND_AMOUNT}) AS total FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE ${SPEND_ROWS} AND a.currency = ? AND IFNULL(c.is_system, 0) = 0 AND t.rule_id IS NULL
       AND t.date >= ? AND t.date <= ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}`,
    [currency, monthStart, today]
  );
  const emis = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(p.emi_amount_minor) AS total FROM loan_payments p
     JOIN loans l ON l.id = p.loan_id
     WHERE p.status IN ('pending', 'overdue') AND l.status != 'closed' AND l.direction = 'borrowed'
       AND p.due_date <= ?`,
    [monthEnd]
  );
  return {
    everydaySpentMinor: Math.max(0, everyday?.total ?? 0),
    dueRestOfMonthMinor: (emis?.total ?? 0) + (await recurringExpensesDue(monthEnd, excludeSensitive)),
  };
}

/**
 * What active repeating expenses (default currency) still owe through `monthEnd`, every run counted: a weekly bill
 * due four more times this month counts four times. A rule's next run moves on as each one is recorded, so one dated
 * today or earlier is not in the ledger yet: a confirm-first rule waits for its tap, and an automatic one posts only
 * when the app opens, which the widget can be drawn before.
 */
async function recurringExpensesDue(monthEnd: string, excludeSensitive = false): Promise<number> {
  const rules = await recurringDueByRule(monthEnd, excludeSensitive);
  return rules.reduce((sum, r) => sum + r.totalMinor, 0);
}

/** `recurringExpensesDue`, rule by rule: how many runs are owed and what they come to. Or the same for transfers into savings. */
async function recurringDueByRule(
  monthEnd: string,
  excludeSensitive = false,
  what: 'bills' | 'savings' = 'bills'
): Promise<{ id: string; count: number; totalMinor: number }[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const rules = await db.getAllAsync<{
    id: string;
    amount_minor: number;
    next_amount_minor: number | null;
    scheduled_date: string | null;
    next_run_date: string;
    frequency: RecurrenceFrequency;
    interval_count: number;
    anchor_day: number | null;
    end_date: string | null;
    hand_entered: number;
  }>(
    `SELECT ${handEnteredSql('r')} AS hand_entered, r.id, r.amount_minor, r.next_amount_minor, r.scheduled_date, r.next_run_date, r.frequency, r.interval_count, r.anchor_day, r.end_date
     FROM recurring_rules r
     JOIN accounts a ON a.id = r.account_id
     WHERE r.active = 1 AND ${
       what === 'bills'
         ? `r.type = 'expense'`
         : `r.type = 'transfer' AND a.type != 'savings'
            AND EXISTS (SELECT 1 FROM accounts pot WHERE pot.id = r.to_account_id AND pot.type = 'savings')`
     } AND a.currency = ? AND r.next_run_date <= ?${
       // A hidden category's repeating payment stays out, like its entries do.
       excludeSensitive ? ` AND NOT ${inPrivateFamily('r.category_id')}` : ''
     }`,
    [currency, monthEnd]
  );
  return rules
    .map((r) => {
      const runs = runsBetween(
        {
          nextRunDate: r.next_run_date,
          scheduledDate: r.scheduled_date,
          frequency: r.frequency,
          intervalCount: r.interval_count,
          anchorDay: r.anchor_day ?? dayOfIsoDate(r.scheduled_date ?? r.next_run_date),
          endDate: r.end_date,
        },
        '',
        monthEnd
      );
      // A one-off amount belongs to the next occurrence alone, when that one is counted.
      const nextCounts = !r.end_date || r.next_run_date <= r.end_date;
      const oneOff = nextCounts ? (r.next_amount_minor ?? r.amount_minor) - r.amount_minor : 0;
      // The run already typed in is in the ledger: not owed again.
      const typed = r.hand_entered && runs > 0 ? 1 : 0;
      const totalMinor = r.amount_minor * runs + oneOff - typed * (r.next_amount_minor ?? r.amount_minor);
      return { id: r.id, count: runs - typed, totalMinor };
    })
    .filter((r) => r.count > 0);
}

/**
 * Still owed through this month: unpaid EMIs through month end, including older arrears, and every run of an active
 * recurring expense that is not recorded yet. Default currency.
 */
export async function getStillToPayThisMonth(
  today: string = toIso(new Date()),
  excludeSensitive = false
): Promise<number> {
  const parts = await getStillToPayParts(today, excludeSensitive);
  return [...parts.values()].reduce((sum, part) => sum + part.totalMinor, 0);
}

/**
 * `getStillToPayThisMonth` split by what Home lists: `loan-<id>` for a loan and the rule's id for a repeating
 * payment, each with how many payments are owed and their sum.
 */
export function getStillToPayParts(
  today: string = toIso(new Date()),
  excludeSensitive = false
): Promise<ReadonlyMap<string, { count: number; totalMinor: number }>> {
  // Home reads the total first and the parts just after it.
  return cachedRead(`stillToPay:${today}:${excludeSensitive}`, () =>
    readStillToPayParts(today, excludeSensitive)
  );
}

async function readStillToPayParts(
  today: string,
  excludeSensitive: boolean
): Promise<ReadonlyMap<string, { count: number; totalMinor: number }>> {
  const db = await getDb();
  const [y, m] = today.split('-').map(Number);
  const monthEnd = `${today.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const emis = await db.getAllAsync<{ loan_id: string; count: number; total: number }>(
    `SELECT p.loan_id, COUNT(*) AS count, SUM(p.emi_amount_minor) AS total FROM loan_payments p
     JOIN loans l ON l.id = p.loan_id
     WHERE p.status IN ('pending', 'overdue') AND l.status != 'closed' AND l.direction = 'borrowed'
       AND p.due_date <= ?
     GROUP BY p.loan_id`,
    [monthEnd]
  );
  const rules = await recurringDueByRule(monthEnd, excludeSensitive);
  return new Map([
    ...emis.map((r) => [`loan-${r.loan_id}`, { count: r.count, totalMinor: r.total }] as const),
    ...rules
      .filter((r) => r.count > 0)
      .map((r) => [r.id, { count: r.count, totalMinor: r.totalMinor }] as const),
  ]);
}

/** Money still in everyday accounts that is spoken for, so it is not free to spend. */
export interface SetAside {
  /** Reserved for goals in bank, cash and wallet accounts. */
  goalsMinor: number;
  /** SIPs and scheduled transfers into savings and investments still to come this month. */
  comingMinor: number;
}

/**
 * What this month's "left to spend" must not count as free. Goals kept in savings accounts are left out: that money
 * left the month when it moved there. So is what a goal keeps for a yearly bill due this month, which the bill itself
 * takes off (unless its category is hidden with `excludeSensitive`, as in getStillToPayParts). A goal counts for no more than its account holds.
 */
export async function getSetAside(
  today: string = toIso(new Date()),
  excludeSensitive = false
): Promise<SetAside> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const [y, m] = today.split('-').map(Number);
  const monthEnd = `${today.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const reserved = await db.getAllAsync<{
    account: string;
    balance: number;
    reserved: number;
    rule_id: string | null;
  }>(
    `SELECT a.id AS account, a.opening_balance_minor + ${ledgerFlowSql('a', `'${today}'`)} AS balance,
       g.reserved_amount_minor AS reserved, b.rule_id AS rule_id
     FROM savings_goals g JOIN accounts a ON a.id = g.linked_account_id
     LEFT JOIN annual_bill_goals b ON b.goal_id = g.id
     WHERE g.reserve_account = 1 AND g.reserved_amount_minor > 0
       AND a.type IN ('bank', 'cash', 'wallet') AND a.currency = ?`,
    [currency]
  );
  const due = reserved.some((r) => r.rule_id)
    ? new Map((await recurringDueByRule(monthEnd, excludeSensitive)).map((r) => [r.id, r.totalMinor]))
    : new Map<string, number>();
  const byAccount = new Map<string, { balance: number; reserved: number }>();
  for (const r of reserved) {
    const row = byAccount.get(r.account) ?? { balance: r.balance, reserved: 0 };
    row.reserved += Math.max(0, r.reserved - ((r.rule_id && due.get(r.rule_id)) || 0));
    byAccount.set(r.account, row);
  }
  const goalsMinor = [...byAccount.values()].reduce(
    (sum, a) => sum + Math.min(a.reserved, Math.max(0, a.balance)),
    0
  );
  const coming = await recurringDueByRule(monthEnd, false, 'savings');
  return { goalsMinor, comingMinor: coming.reduce((sum, r) => sum + r.totalMinor, 0) };
}

export interface DailyGoalStreakPoint {
  date: string;
  streakDays: number;
  /** False before the first expense: there was nothing to keep under the goal yet. */
  tracked?: boolean;
}

/**
 * For each of the last `days` days (ending `today`): the under-goal streak length ending that day. Looks back
 * past the visible window so streaks continue rather than reset to 1; zero-expense days count as under goal.
 */
export async function getDailyGoalStreakSeries(
  goalMinor: number,
  days = 5,
  today: string = toIso(new Date()),
  excludeSensitive = false
): Promise<DailyGoalStreakPoint[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  // Floor the lookback at the first expense in the default currency (as getDailyExpenseTotals below);
  // otherwise empty pre-install days read as "under goal" and a new user sees a decades-long streak.
  const earliestRow = await db.getFirstAsync<{ earliest: string | null }>(
    `SELECT MIN(t.date) as earliest FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.type = 'expense' AND a.currency = ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}`,
    [currency]
  );
  const start = earliestRow?.earliest ?? today;
  const visibleStart = addDaysToIsoDate(today, -(days - 1));
  // Seed the visible window from the last break before it: found walking the days backwards from the window, so it
  // stops at that break instead of adding up every day since the first expense.
  const lastBreak = await db.getFirstAsync<{ date: string }>(
    `SELECT t.date AS date FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.type = 'expense' AND a.currency = ? AND t.date < ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
     GROUP BY t.date
     HAVING SUM(t.amount_minor) > ?
     ORDER BY t.date DESC
     LIMIT 1`,
    [currency, visibleStart, goalMinor]
  );
  const visible = await getDailyExpenseTotals(
    { start: visibleStart, end: today },
    excludeSensitive,
    'outgoing'
  );
  const overGoal = new Set(visible.filter((day) => day.totalMinor > goalMinor).map((day) => day.date));
  const runStart = lastBreak ? addDaysToIsoDate(lastBreak.date, 1) : start;
  let streak = runStart < visibleStart ? rangeDays({ start: runStart, end: visibleStart }) - 1 : 0;
  return isoDatesInRange(visibleStart, today).map((date) => {
    const tracked = date >= start;
    streak = tracked && !overGoal.has(date) ? streak + 1 : 0;
    return { date, streakDays: streak, tracked };
  });
}

export interface PeriodComparison {
  period: ReportPeriod;
  current: PeriodSummary;
  previous: PeriodSummary;
  incomeChangePct: number | null;
  expenseChangePct: number | null;
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null; // undefined growth from zero base
  return ((current - previous) / Math.abs(previous)) * 100;
}

/**
 * The category whose spend grew most (>20%) vs its prior-period total. Pure over fetched breakdowns (no query);
 * categories with no prior-period spend are skipped (nothing to compare).
 */
export function findTopGrowingCategory(
  current: CategoryBreakdownItem[],
  previous: CategoryBreakdownItem[]
): { categoryId: string; name: string; pctChange: number } | null {
  let best: { categoryId: string; name: string; pctChange: number } | null = null;
  for (const cat of current) {
    const prevTotal = previous.find((p) => p.categoryId === cat.categoryId)?.totalMinor ?? 0;
    if (prevTotal === 0) continue;
    const pctChange = ((cat.totalMinor - prevTotal) / prevTotal) * 100;
    if (pctChange > 20 && (!best || pctChange > best.pctChange)) {
      best = { categoryId: cat.categoryId, name: cat.name, pctChange };
    }
  }
  return best;
}

/**
 * This month so far against the same days of last month (all of it, when last month was shorter): the fair
 * comparison while a month is in progress, since this month's first days set against all of last month always
 * look like "less".
 */
export function getMonthToDateRanges(reference: Date = new Date()): {
  current: DateRange;
  previous: DateRange;
} {
  const day = reference.getDate();
  const curStart = new Date(reference.getFullYear(), reference.getMonth(), 1);
  const prevStart = new Date(reference.getFullYear(), reference.getMonth() - 1, 1);
  const prevMonthEnd = new Date(reference.getFullYear(), reference.getMonth(), 0);
  const prevSameDay = new Date(prevStart.getFullYear(), prevStart.getMonth(), day);
  return {
    current: { start: toIso(curStart), end: toIso(reference) },
    previous: {
      start: toIso(prevStart),
      end: toIso(prevSameDay > prevMonthEnd ? prevMonthEnd : prevSameDay),
    },
  };
}

/** What a month so far spent and earned against the same days of the month before. */
export function getMonthToDateComparison(reference: Date = new Date()): Promise<PeriodComparison> {
  const { current, previous } = getMonthToDateRanges(reference);
  return getRangeComparison(current, previous, 'month');
}

export async function getPeriodComparison(
  period: ReportPeriod,
  reference: Date = new Date()
): Promise<PeriodComparison> {
  const { current, previous } = getPeriodRanges(period, reference);
  return getRangeComparison(current, previous, period);
}

/**
 * The same comparison against two explicit ranges, for the period navigator (any past month or year,
 * not only the one containing today).
 */
export function getRangeComparison(
  current: DateRange,
  previous: DateRange,
  period: ReportPeriod = 'month'
): Promise<PeriodComparison> {
  // Home, its Needs you list, the widgets and Activity all ask for this month's; computed once per change.
  return cachedRead(
    `rangeComparison:${current.start}:${current.end}:${previous.start}:${previous.end}:${period}`,
    () => readRangeComparison(current, previous, period)
  );
}

async function readRangeComparison(
  current: DateRange,
  previous: DateRange,
  period: ReportPeriod
): Promise<PeriodComparison> {
  const [curSummary, prevSummary] = await Promise.all([
    getPeriodSummary(current),
    getPeriodSummary(previous),
  ]);
  return {
    period,
    current: curSummary,
    previous: prevSummary,
    incomeChangePct: pctChange(curSummary.incomeMinor, prevSummary.incomeMinor),
    expenseChangePct: pctChange(curSummary.expenseMinor, prevSummary.expenseMinor),
  };
}
