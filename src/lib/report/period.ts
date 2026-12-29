import { addMonthsToIsoDate } from '@/lib/date';
import { customRangeLabel, financialYearOf, financialYearRange } from '@/lib/period';

/**
 * The span an export covers: one month, one calendar year, one April to March financial year (named by the year it
 * starts in), the range Reports was showing, or everything. Dates are plain `YYYY-MM-DD` strings
 * throughout (the app's own storage format), so comparing them as text is the same as comparing days.
 */
export type ReportPeriod =
  | { kind: 'month'; year: number; month: number } // month is 1–12
  | { kind: 'year'; year: number }
  | { kind: 'fy'; year: number }
  | { kind: 'range'; from: string; to: string }
  | { kind: 'all' };

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
export const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));
export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Monday = 0 … Sunday = 6 for a `YYYY-MM-DD` date. */
export function weekdayIndex(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** Whole days from `a` to `b` (both `YYYY-MM-DD`); negative when `b` is earlier. */
export function daysBetween(a: string, b: string): number {
  const t = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** First and last day of the period; `all` spans the given entry dates (null when there are none). */
export function periodRange(period: ReportPeriod, dates: string[] = []): { from: string; to: string } | null {
  if (period.kind === 'month') {
    const last = daysInMonth(period.year, period.month);
    return {
      from: `${period.year}-${pad(period.month)}-01`,
      to: `${period.year}-${pad(period.month)}-${pad(last)}`,
    };
  }
  if (period.kind === 'year') return { from: `${period.year}-01-01`, to: `${period.year}-12-31` };
  if (period.kind === 'fy') {
    const { start, end } = financialYearRange(period.year);
    return { from: start, to: end };
  }
  if (period.kind === 'range') return { from: period.from, to: period.to };
  if (!dates.length) return null;
  let from = dates[0].slice(0, 10);
  let to = from;
  for (const d of dates) {
    const day = d.slice(0, 10);
    if (day < from) from = day;
    if (day > to) to = day;
  }
  return { from, to };
}

export function inPeriod(date: string, period: ReportPeriod): boolean {
  const day = date.slice(0, 10);
  if (period.kind === 'all') return true;
  const range = periodRange(period)!;
  return day >= range.from && day <= range.to;
}

/** The span two dates cover, as the month, year or financial year it is when it is a whole one. */
export function periodOfRange(from: string, to: string): ReportPeriod {
  const year = Number(from.slice(0, 4));
  const whole: ReportPeriod[] = [
    { kind: 'month', year, month: Number(from.slice(5, 7)) },
    { kind: 'year', year },
    { kind: 'fy', year },
  ];
  return (
    whole.find((p) => {
      const range = periodRange(p)!;
      return range.from === from && range.to === to;
    }) ?? { kind: 'range', from, to }
  );
}

export function previousPeriod(period: ReportPeriod): ReportPeriod | null {
  if (period.kind === 'month') {
    return period.month === 1
      ? { kind: 'month', year: period.year - 1, month: 12 }
      : { kind: 'month', year: period.year, month: period.month - 1 };
  }
  if (period.kind === 'year' || period.kind === 'fy') return { kind: period.kind, year: period.year - 1 };
  return null;
}

/**
 * What a period is compared with: the whole one before it, or, while the period is still running, only up to
 * the same date in it (capped at that month's last day), so three weeks are never set against a whole month. Going by
 * the date, not a count of days, keeps a year's comparison right after a 29 February in either year.
 */
export function comparisonRange(
  period: ReportPeriod,
  today: string
): { from: string; to: string; partial: boolean } | null {
  const before = previousPeriod(period);
  const range = periodRange(period);
  const previous = before && periodRange(before);
  if (!range || !previous) return null;
  if (today < range.from || today >= range.to) return { ...previous, partial: false };
  return {
    from: previous.from,
    to: addMonthsToIsoDate(today, period.kind === 'month' ? -1 : -12),
    partial: true,
  };
}

export function periodLabel(period: ReportPeriod): string {
  if (period.kind === 'month') return `${MONTH_NAMES[period.month - 1]} ${period.year}`;
  if (period.kind === 'year') return String(period.year);
  if (period.kind === 'fy') return customRangeLabel(financialYearRange(period.year));
  if (period.kind === 'range') return customRangeLabel({ start: period.from, end: period.to });
  return 'All time';
}

/** File-name stem: yume-2026-09, yume-2026, yume-fy-2026-27, yume-2026-09-01-to-2026-09-20, yume-all. */
export function periodFileStem(period: ReportPeriod): string {
  if (period.kind === 'month') return `yume-${period.year}-${pad(period.month)}`;
  if (period.kind === 'year') return `yume-${period.year}`;
  if (period.kind === 'fy') return `yume-fy-${period.year}-${pad((period.year + 1) % 100)}`;
  if (period.kind === 'range') return `yume-${period.from}-to-${period.to}`;
  return 'yume-all';
}

/** Years with entries (newest first) and, per year, the months with entries (newest first). */
export function availablePeriods(dates: string[]): { years: number[]; months: Map<number, number[]> } {
  const months = new Map<number, Set<number>>();
  for (const d of dates) {
    const year = Number(d.slice(0, 4));
    const month = Number(d.slice(5, 7));
    if (!Number.isFinite(year) || !(month >= 1 && month <= 12)) continue;
    if (!months.has(year)) months.set(year, new Set());
    months.get(year)!.add(month);
  }
  const years = [...months.keys()].sort((a, b) => b - a);
  return {
    years,
    months: new Map(years.map((y) => [y, [...months.get(y)!].sort((a, b) => b - a)])),
  };
}

/** The latest period with entries of the given kind, to open the picker on. */
export function latestPeriod(kind: ReportPeriod['kind'], dates: string[], today: string): ReportPeriod {
  const { years, months } = availablePeriods(dates);
  const thisYear = Number(today.slice(0, 4));
  const year = years[0] ?? thisYear;
  if (kind === 'all') return { kind: 'all' };
  if (kind === 'year') return { kind: 'year', year };
  if (kind === 'fy') {
    const latest = dates.length > 0 ? dates.reduce((a, b) => (b > a ? b : a)) : today;
    return { kind: 'fy', year: financialYearOf(latest.slice(0, 10)) };
  }
  return { kind: 'month', year, month: months.get(year)?.[0] ?? Number(today.slice(5, 7)) };
}
