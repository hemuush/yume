import { parseLocalIsoDate, toLocalIsoDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import type {
  AccountBreakdownItem,
  CashFlowPoint,
  CategoryBreakdownItem,
  CategoryTrack,
  DailyExpensePoint,
  TrendPoint,
} from '@/db/reports';
import { roundedMinor } from '@/lib/round';

/** A period up to this many days is drawn day by day; a longer one by month. */
export const RANGE_DAY_GRID_MAX_DAYS = 62;

/**
 * The day-detail popup's footer figure: net (income − expense, signed) when the day has income, else the
 * total spent. Transfers between your own accounts never count.
 */
export function summariseDayTotal(txs: { type: 'income' | 'expense' | 'transfer'; amountMinor: number }[]): {
  label: 'Net this day' | 'Total spent';
  amountMinor: number;
  sign: '+' | '−' | '';
} {
  let inMinor = 0;
  let outMinor = 0;
  for (const t of txs) {
    if (t.type === 'income') inMinor += t.amountMinor;
    else if (t.type === 'expense') outMinor += t.amountMinor;
  }
  if (inMinor > 0) {
    const net = inMinor - outMinor;
    return { label: 'Net this day', amountMinor: Math.abs(net), sign: net >= 0 ? '+' : '−' };
  }
  return { label: 'Total spent', amountMinor: outMinor, sign: outMinor > 0 ? '−' : '' };
}

/** Rolling average of the prior months in a monthly trend (excludes the last / current point). */
export function baselineFromTrend(trend: TrendPoint[]): number | null {
  const nowMonth = toLocalIsoDate(new Date()).slice(0, 7);
  const available = trend.filter((t) => t.recorded !== false);
  const prior = available
    .slice(0, -1)
    .filter((t) => !t.month || t.month < nowMonth)
    .map((t) => t.totalMinor);
  if (prior.length < 2) return null;
  return prior.reduce((a, b) => a + b, 0) / prior.length;
}

/** Per-category % change vs the same category last period, keyed by categoryId. */
export function categoryDeltas(
  current: CategoryBreakdownItem[],
  previous: CategoryBreakdownItem[]
): Map<string, number | null> {
  const prev = new Map(previous.map((c) => [c.categoryId, c.totalMinor]));
  const out = new Map<string, number | null>();
  for (const c of current) {
    const p = prev.get(c.categoryId) ?? 0;
    out.set(c.categoryId, p === 0 ? null : ((c.totalMinor - p) / p) * 100);
  }
  return out;
}

/** How far each category moved from the period before, in money; categories new this period are left out. */
export function categoryChanges(
  current: CategoryBreakdownItem[],
  previous: CategoryBreakdownItem[]
): Map<string, number> {
  const prev = new Map(previous.map((c) => [c.categoryId, c.totalMinor]));
  const out = new Map<string, number>();
  for (const c of current) {
    const p = prev.get(c.categoryId);
    if (p) out.set(c.categoryId, c.totalMinor - p);
  }
  return out;
}

/** Accounts have no colour of their own, so each takes the next of these pastel tones by its place in the list. */
const ACCOUNT_COLORS = ['#8CB8E8', '#F0876A', '#9CC96B', '#E0AC3F', '#6CCFC0', '#C9B8FF', '#FFA8CE'];

/** An account breakdown as category rows, so the category bar and list can show it unchanged. */
export function accountRows(items: AccountBreakdownItem[]): CategoryBreakdownItem[] {
  return items.map((a, i) => ({
    categoryId: a.accountId,
    name: a.name,
    color: ACCOUNT_COLORS[i % ACCOUNT_COLORS.length],
    totalMinor: a.totalMinor,
    hasSubcategories: a.topCategories.length > 0,
    isSensitive: false,
  }));
}

interface DaySpendFacts {
  /** Days so far that had spending. */
  spendDays: number;
  /** Days counted so far: the whole period, or up to today for the one in progress. */
  countedDays: number;
  /** Spending dated after today (logged ahead): in the total, but not in the days. */
  laterMinor: number;
  /** The total, less what is dated ahead, over the days so far. */
  perDayMinor: number;
}

/**
 * The headline's day figures. Entries dated after today count in the period total but not its days, so they
 * stay out of "spent on X of Y days" and the per-day average (else "5 of 3 days" overstates the pace).
 */
export function daySpendFacts(
  daily: DailyExpensePoint[],
  range: { start: string; end: string },
  today: string,
  totalMinor: number
): DaySpendFacts {
  const last = today < range.end ? today : range.end;
  let countedDays = 0;
  for (let d = parseLocalIsoDate(range.start); toLocalIsoDate(d) <= last; d.setDate(d.getDate() + 1)) {
    countedDays++;
  }
  const spendDays = daily.filter((d) => d.totalMinor > 0 && d.date <= last).length;
  const laterMinor = daily.filter((d) => d.date > last).reduce((s, d) => s + d.totalMinor, 0);
  const perDayMinor = countedDays > 0 ? Math.round(Math.max(0, totalMinor - laterMinor) / countedDays) : 0;
  return { spendDays, countedDays, laterMinor, perDayMinor };
}

interface KeptSummary {
  /** Finished months with any activity: the ones the figures below are over. */
  months: number;
  /** The first and last of them, by label. */
  from: string;
  to: string;
  avgKeptMinor: number;
  best: { label: string; keptMinor: number; ratePct: number | null };
  /** Finished months that kept something. */
  inBlack: number;
  /** Kept as a share of income over those months; null when none had income. */
  usualRatePct: number | null;
}

/** What was left after spending (income minus spending), which can be negative. */
const keptOf = (p: CashFlowPoint) => p.incomeMinor - p.expenseMinor;

// Match the visible income and spending in MoneyFlow. Keep analytics on exact amounts.
export const displayedKept = (p: CashFlowPoint) => roundedMinor(p.incomeMinor) - roundedMinor(p.expenseMinor);

/** How much of a month's income was kept, as a %; null when it had no income. */
function keptRatePct(p: CashFlowPoint): number | null {
  return p.incomeMinor > 0 ? Math.round((keptOf(p) / p.incomeMinor) * 100) : null;
}

/** Fewer finished months than this and an average or a "best month" says nothing. */
const KEPT_MIN_MONTHS = 2;

/** Kept, averaged over the finished months (a month still going is left out); null with too few of them. */
export function keptSummary(points: CashFlowPoint[], inProgress: boolean): KeptSummary | null {
  const done = (inProgress ? points.slice(0, -1) : points).filter(
    (p) =>
      p.recorded !== false &&
      (!p.month || p.month < toLocalIsoDate(new Date()).slice(0, 7)) &&
      (p.recorded === true || p.incomeMinor > 0 || p.expenseMinor > 0)
  );
  if (done.length < KEPT_MIN_MONTHS) return null;
  const kept = done.map(keptOf);
  const income = done.reduce((s, p) => s + p.incomeMinor, 0);
  let bestAt = 0;
  kept.forEach((v, i) => {
    if (v > kept[bestAt]) bestAt = i;
  });
  return {
    months: done.length,
    from: done[0].label,
    to: done[done.length - 1].label,
    avgKeptMinor: Math.round(kept.reduce((a, b) => a + b, 0) / done.length),
    best: { label: done[bestAt].label, keptMinor: kept[bestAt], ratePct: keptRatePct(done[bestAt]) },
    inBlack: kept.filter((v) => v > 0).length,
    usualRatePct: income > 0 ? Math.round((kept.reduce((a, b) => a + b, 0) / income) * 100) : null,
  };
}

/** The sentence under the in-and-out bars for one month; `live` is a month still going. */
export function cashFlowReadLine(p: CashFlowPoint, live: boolean, usualRatePct: number | null): string {
  const lead = live ? `${p.label} so far` : p.label;
  const spent = formatMoney(roundedMinor(p.expenseMinor));
  if (p.incomeMinor <= 0) return `${lead}: no income recorded, ${spent} out.`;
  const kept = displayedKept(p);
  const rate = keptRatePct(p);
  const flow = `${lead}: ${formatMoney(roundedMinor(p.incomeMinor))} in, ${spent} out.`;
  if (kept < 0) return `${flow} ${formatMoney(roundedMinor(-kept))} more went out than came in.`;
  const share = `${rate}%`;
  if (live && usualRatePct != null)
    return `${flow} You have kept ${share} of it, your usual is ${usualRatePct}%.`;
  // The last words stay together: "48% of it." never leaves "of it." alone on a line.
  return `${flow} Kept ${formatMoney(roundedMinor(kept))}, ${share}\u00A0of\u00A0it.`;
}

export interface CategoryAgainstUsual {
  categoryId: string;
  name: string;
  color: string;
  totalsMinor: number[];
  nowMinor: number;
  /** The average of the category's earlier months, counted from the first one it had spending. */
  usualMinor: number;
  /** This month as a % of usual. */
  pct: number;
}

/**
 * Each category's latest month against its own usual, furthest over (in money) first. A category needs two
 * earlier months of history to have a usual; the rest are left out rather than compared to nothing.
 */
export function categoriesAgainstUsual(tracks: CategoryTrack[]): CategoryAgainstUsual[] {
  const rows: CategoryAgainstUsual[] = [];
  for (const t of tracks) {
    const prior = t.totalsMinor.slice(0, -1);
    const first = prior.findIndex((v) => v > 0);
    if (first < 0) continue;
    const span = prior.slice(first);
    if (span.length < 2) continue;
    const usualMinor = span.reduce((a, b) => a + b, 0) / span.length;
    const nowMinor = t.totalsMinor[t.totalsMinor.length - 1];
    rows.push({
      categoryId: t.categoryId,
      name: t.name,
      color: t.color,
      totalsMinor: t.totalsMinor,
      nowMinor,
      usualMinor,
      pct: Math.round((nowMinor / usualMinor) * 100),
    });
  }
  return rows.sort(
    (a, b) => b.nowMinor - b.usualMinor - (a.nowMinor - a.usualMinor) || a.name.localeCompare(b.name)
  );
}

/** What this month's budgets cover: their combined limit and what has been spent inside them. */
export interface BudgetCover {
  limitMinor: number;
  spentMinor: number;
  count: number;
}

/**
 * Budgets only watch the categories they are set on, so they are compared with the spending in those
 * categories, never with the whole month's spending. A budget on a subcategory whose parent also has one is
 * already inside the parent's, so it is left out rather than counted twice. Null when there are none.
 */
export function budgetCover(
  budgets: {
    budget: { categoryId: string };
    parentCategoryId?: string | null;
    spentMinor: number;
    effectiveLimitMinor: number;
  }[]
): BudgetCover | null {
  const covered = new Set(budgets.map((b) => b.budget.categoryId));
  const own = budgets.filter((b) => !b.parentCategoryId || !covered.has(b.parentCategoryId));
  const limitMinor = own.reduce((sum, b) => sum + b.effectiveLimitMinor, 0);
  if (own.length === 0 || limitMinor <= 0) return null;
  return { limitMinor, spentMinor: own.reduce((sum, b) => sum + b.spentMinor, 0), count: own.length };
}
