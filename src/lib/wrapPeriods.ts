import { addDaysToIsoDate, isIsoDate, parseLocalIsoDate, toLocalIsoDate } from './date';
import { dayMonth, dayMonthYear } from './dateLabels';
import { periodRange } from './period';

export type WrapPeriod = 'month' | 'week';

export function wrapPeriodContaining(period: WrapPeriod, date: Date) {
  if (period === 'month') return periodRange({ granularity: 'month', offset: 0 }, date);
  const start = addDaysToIsoDate(toLocalIsoDate(date), -date.getDay());
  return { start, end: addDaysToIsoDate(start, 6) };
}

/** A period ending today is still in progress. */
export function lastCompletedWrap(period: WrapPeriod, today: Date) {
  const current = wrapPeriodContaining(period, today);
  return wrapPeriodContaining(period, parseLocalIsoDate(addDaysToIsoDate(current.start, -1)));
}

export function resolveWrapPeriod(period: WrapPeriod, date: string | undefined, today: Date) {
  const latest = lastCompletedWrap(period, today);
  if (!isIsoDate(date) || date > latest.end) return latest;
  return wrapPeriodContaining(period, parseLocalIsoDate(date));
}

export function wrapDateLabel({ start, end }: { start: string; end: string }): string {
  const startLabel = start.slice(0, 4) === end.slice(0, 4) ? dayMonth(start) : dayMonthYear(start);
  return `${startLabel} – ${dayMonthYear(end)}`;
}
