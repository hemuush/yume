import type { MonthlySpend } from '@/db/budgetHistory';
import type { Category } from '@/types';
import { isFixedCategoryName } from '@/lib/fixedCategory';
import { moneyStep } from './budgetForecast';

/** The `count` months before `periodMonth` ("YYYY-MM"), oldest first. */
export function monthsBefore(periodMonth: string, count: number): string[] {
  const [y, m] = periodMonth.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(y, m - 1 - count + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

/** A category's total in each of `months`, its subcategories' included, never below zero. */
export function monthTotals(spend: MonthlySpend[], categoryId: string, months: string[]): number[] {
  return months.map((month) =>
    Math.max(
      0,
      spend
        .filter((s) => s.month === month && (s.categoryId === categoryId || s.parentId === categoryId))
        .reduce((sum, s) => sum + s.totalMinor, 0)
    )
  );
}

/**
 * What each category usually costs a month, as a round figure: its average over the months before this one that hold
 * any spending at all (a new install has fewer than three). A category that was not spent on in every one of them (a
 * holiday, a repair) has no usual month and is left out.
 */
export function usualSpend(
  spend: MonthlySpend[],
  categories: Category[],
  months: string[]
): Map<string, number> {
  const used = months.filter((month) => spend.some((s) => s.month === month));
  const usual = new Map<string, number>();
  if (used.length === 0) return usual;
  for (const { id } of categories) {
    const totals = monthTotals(spend, id, used);
    const average = totals.reduce((a, b) => a + b, 0) / used.length;
    if (average < 100 || totals.some((total) => total <= 0)) continue;
    const step = moneyStep(average);
    usual.set(id, Math.round(average / step) * step);
  }
  return usual;
}

/** The largest everyday costs without a budget yet: what a first set of budgets starts from. Bills are left out. */
export function everydaySuggestions(
  categories: Category[],
  usual: ReadonlyMap<string, number>,
  count = 3
): Category[] {
  return categories
    .filter((c) => c.parentId === null && !c.isSensitive && usual.has(c.id) && !isFixedCategoryName(c.name))
    .sort((a, b) => usual.get(b.id)! - usual.get(a.id)!)
    .slice(0, count);
}

export interface Unbudgeted {
  totalMinor: number;
  /** The categories it went to, the largest first. */
  names: string[];
  /** The largest one, for the form to start on. */
  categoryId: string;
}

/** This month's spending that no budget covers, by category; null when there is none. */
export function unbudgetedSpend(
  spend: MonthlySpend[],
  categories: Category[],
  budgeted: ReadonlySet<string>,
  month: string
): Unbudgeted | null {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  for (const s of spend) {
    if (s.month !== month || budgeted.has(s.categoryId) || (s.parentId && budgeted.has(s.parentId))) continue;
    const key = s.parentId ?? s.categoryId;
    totals.set(key, (totals.get(key) ?? 0) + s.totalMinor);
  }
  const rows = [...totals].filter(([id, total]) => total > 0 && byId.has(id)).sort((a, b) => b[1] - a[1]);
  if (rows.length === 0) return null;
  return {
    totalMinor: rows.reduce((sum, [, total]) => sum + total, 0),
    names: rows.map(([id]) => byId.get(id)!.name),
    categoryId: rows[0][0],
  };
}
