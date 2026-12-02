import { isoDatesInRange } from '@/lib/date';
import { PACE_MIN_DAY } from '@/lib/pace';

/** One point of the month's running total: its day of the month (1-based) and everything spent up to it. */
export interface CurvePoint {
  day: number;
  date: string;
  /** What went out that day. */
  dayMinor: number;
  /** What went out from the 1st through this day. */
  totalMinor: number;
}

export interface MonthCurve {
  points: CurvePoint[];
  daysInMonth: number;
  /** The last day drawn: today for the current month, the month's last day for a past one. */
  lastDay: number;
  /** Whether the month is still running (today is inside it). */
  current: boolean;
}

/**
 * The month's spending as a running total, one point per day from the 1st, for Home's month line. `daily` is the
 * per-day outgoing total (getDailyExpenseTotals); days with nothing spent still get a point, so the line stays
 * flat across them instead of jumping. A current month stops at `today`; a past one runs to its last day.
 */
export function buildMonthCurve(
  daily: readonly { date: string; totalMinor: number }[],
  monthStart: string,
  monthEnd: string,
  today: string
): MonthCurve {
  const current = today >= monthStart && today <= monthEnd;
  const end = current ? today : monthEnd;
  const byDate = new Map(daily.map((row) => [row.date, row.totalMinor]));
  let running = 0;
  const points = isoDatesInRange(monthStart, end).map((date, i) => {
    const dayMinor = Math.max(0, byDate.get(date) ?? 0);
    running += dayMinor;
    return { day: i + 1, date, dayMinor, totalMinor: running };
  });
  return {
    points,
    daysInMonth: isoDatesInRange(monthStart, monthEnd).length,
    lastDay: points.length,
    current,
  };
}

/**
 * How far the month's spending is from an even pace through the month, given what the month has to spend in all
 * (what went out plus what is still free after bills). Positive = spending ahead of the even line. Null when there
 * is too little month to judge (before the 5th, as for the forecast) or nothing to spend.
 */
export function paceGap(
  spentMinor: number,
  spendableMinor: number,
  day: number,
  daysInMonth: number
): number | null {
  if (day < PACE_MIN_DAY || !(spendableMinor > 0) || daysInMonth < 1) return null;
  const even = (spendableMinor * day) / daysInMonth;
  return Math.round(spentMinor - even);
}
