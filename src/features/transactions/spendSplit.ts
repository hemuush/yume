import type { Category, Transaction } from '@/types';

/** How many categories are named; the others share the bar's quiet end. */
const NAMED = 3;

export interface SpendSplit {
  /** The biggest top-level categories of the period, biggest first. */
  top: { id: string; minor: number; percent: number }[];
  /** Spending outside them, uncategorised entries included. */
  restMinor: number;
}

/**
 * Where a period's spending went, by top-level category: expenses less the refunds that came back on them, over the
 * days up to today. Null when nothing was spent.
 */
export function spendSplit(
  transactions: readonly Transaction[],
  categoriesById: ReadonlyMap<string, Category>,
  fromDate: string,
  toDate: string,
  todayIso: string
): SpendSplit | null {
  const last = toDate < todayIso ? toDate : todayIso;
  const sums = new Map<string | null, number>();
  for (const tx of transactions) {
    if (tx.date < fromDate || tx.date > last) continue;
    const signed = tx.type === 'expense' ? tx.amountMinor : tx.isRefund ? -tx.amountMinor : 0;
    if (!signed) continue;
    const category = tx.categoryId ? categoriesById.get(tx.categoryId) : undefined;
    const id = category ? (category.parentId ?? category.id) : null;
    sums.set(id, (sums.get(id) ?? 0) + signed);
  }
  // A category whose refunds outweigh its spending took nothing from the period.
  const spent = [...sums].filter(([, minor]) => minor > 0).sort((a, b) => b[1] - a[1]);
  const total = spent.reduce((sum, [, minor]) => sum + minor, 0);
  const top = spent
    .filter((entry): entry is [string, number] => entry[0] !== null)
    .slice(0, NAMED)
    .map(([id, minor]) => ({ id, minor, percent: Math.round((minor / total) * 100) }));
  if (top.length === 0) return null;
  return { top, restMinor: total - top.reduce((sum, c) => sum + c.minor, 0) };
}

/** What a day of the month has cost: over the days so far for the month under way, over all of them once it is past. */
export function monthAverageMinor(spentMinor: number, fromDate: string, toDate: string, todayIso: string) {
  if (fromDate > todayIso) return 0;
  const last = toDate < todayIso ? toDate : todayIso;
  return Math.round(spentMinor / Number(last.slice(8)));
}
