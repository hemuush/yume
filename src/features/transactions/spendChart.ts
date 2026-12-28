import { Transaction } from '@/types';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';

export interface SpendBar {
  /** Unique key — the day's own ISO date, or a week bucket's start date. */
  key: string;
  /** What shows under the bar — a weekday initial for a daily bar, a day-range ("6–12") for a weekly one. */
  label: string;
  totalMinor: number;
  /** True for the bar covering today: its label is bold. */
  isCurrent: boolean;
  /**
   * A bar that is not one: 'outside' = a day of the neighbouring month in a week's seven fixed columns, 'future' = a
   * day, or a month's week, that has not started. Both are a faint dot, cannot be tapped, and stay out of the average.
   */
  state?: 'outside' | 'future';
}

const WEEKDAY_INITIAL = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Spending of the days, less any money that came back on it as a refund; never below zero. */
function sumExpenses(transactions: Transaction[], fromDate: string, toDate: string): number {
  let totalMinor = 0;
  for (const tx of transactions) {
    if (tx.date < fromDate || tx.date > toDate) continue;
    if (tx.type === 'expense') totalMinor += tx.amountMinor;
    else if (tx.isRefund) totalMinor -= tx.amountMinor;
  }
  return Math.max(0, totalMinor);
}

/**
 * The seven Sunday-to-Saturday columns of one week of a month: days outside the month are placeholders, days
 * after today are empty, only real days carry spend (a short first/last week keeps its place in the row).
 */
export function buildWeekSpendBars(
  transactions: Transaction[],
  week: { start: string; end: string },
  todayIso: string
): SpendBar[] {
  const sunday = addDaysToIsoDate(week.start, -parseLocalIsoDate(week.start).getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysToIsoDate(sunday, i);
    const base = { key: date, label: WEEKDAY_INITIAL[i], isCurrent: date === todayIso };
    if (date < week.start || date > week.end) {
      return { ...base, totalMinor: 0, state: 'outside' as const };
    }
    if (date > todayIso) return { ...base, totalMinor: 0, state: 'future' as const };
    return { ...base, totalMinor: sumExpenses(transactions, date, date) };
  });
}

/**
 * Splits a month into Sunday-Saturday calendar weeks, clipped to the month's start/end so the first and last
 * can be partial; shared by `buildWeeklySpendBars` and its tests.
 */
export function weekRangesInMonth(monthStart: string, monthEnd: string): { start: string; end: string }[] {
  const ranges: { start: string; end: string }[] = [];
  let cursor = monthStart;
  while (cursor <= monthEnd) {
    const dow = parseLocalIsoDate(cursor).getDay(); // 0 = Sunday
    const daysLeftInWeek = 6 - dow;
    let end = addDaysToIsoDate(cursor, daysLeftInWeek);
    if (end > monthEnd) end = monthEnd;
    ranges.push({ start: cursor, end });
    cursor = addDaysToIsoDate(end, 1);
  }
  return ranges;
}

/**
 * One bar per calendar week of a month (Month scope); a week still to come is empty, as a day to come is in a week.
 */
export function buildWeeklySpendBars(
  transactions: Transaction[],
  monthStart: string,
  monthEnd: string,
  todayIso: string
): SpendBar[] {
  return weekRangesInMonth(monthStart, monthEnd).map(({ start, end }) => {
    const startDay = parseLocalIsoDate(start).getDate();
    const endDay = parseLocalIsoDate(end).getDate();
    const base = {
      key: start,
      label: startDay === endDay ? String(startDay) : `${startDay}–${endDay}`,
      isCurrent: todayIso >= start && todayIso <= end,
    };
    if (start > todayIso) return { ...base, totalMinor: 0, state: 'future' as const };
    return { ...base, totalMinor: sumExpenses(transactions, start, end) };
  });
}
