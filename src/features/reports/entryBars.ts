import type { DateRange, Transaction } from '@/types';
import { addDaysToIsoDate } from '@/lib/date';

export type EntryBar = { key: string; totalMinor: number };

/** What an entry adds to its category's total: a refund takes away. */
export const spentBy = (tx: Transaction) => (tx.isRefund ? -tx.amountMinor : tx.amountMinor);

/** The day (or, over a long period, the month) an entry is drawn under. */
export const barKey = (date: string, byMonth: boolean) => (byMonth ? date.slice(0, 7) : date);

/** One bar for each day of the period, or for each month of a long one. */
export function entryBars(entries: Transaction[], range: DateRange, byMonth: boolean): EntryBar[] {
  const totals = new Map<string, number>();
  for (const tx of entries) {
    const key = barKey(tx.date, byMonth);
    totals.set(key, (totals.get(key) ?? 0) + spentBy(tx));
  }
  const bars: EntryBar[] = [];
  if (byMonth) {
    let [year, month] = range.start.split('-').map(Number);
    const last = range.end.slice(0, 7);
    for (;;) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      if (key > last) return bars;
      bars.push({ key, totalMinor: totals.get(key) ?? 0 });
      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }
  }
  for (let day = range.start; day <= range.end; day = addDaysToIsoDate(day, 1))
    bars.push({ key: day, totalMinor: totals.get(day) ?? 0 });
  return bars;
}
