import type { EntryMonth } from '@/db/exportSummary';
import { MONTH_SHORT, ReportPeriod, inPeriod, latestPeriod, periodRange } from '@/lib/report/period';
import { financialYearOf } from '@/lib/period';
import { toLocalIsoDate } from '@/lib/date';

const ym = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

/**
 * How many entries and how much spending the chosen period holds, for the line above the button. A range that isn't made
 * of whole months is counted by day instead (readRangePreview).
 */
export function previewFor(
  months: EntryMonth[],
  period: ReportPeriod,
  today: string = toLocalIsoDate(new Date())
): { count: number; spentMinor: number } {
  // A period still running ends today, so the months to come are not in its file.
  const range = periodRange(period);
  const running = !range || (range.from <= today && today < range.to);
  const inside = months.filter(
    (m) =>
      !(running && m.month > today.slice(0, 7)) &&
      (period.kind === 'all'
        ? true
        : period.kind === 'year'
          ? m.month.startsWith(`${period.year}-`)
          : period.kind === 'month'
            ? m.month === ym(period.year, period.month)
            : inPeriod(`${m.month}-01`, period))
  );
  return {
    count: inside.reduce((n, m) => n + m.count, 0),
    spentMinor: Math.max(
      0,
      inside.reduce((n, m) => n + m.spentMinor, 0)
    ),
  };
}

/** The next older (-1) or newer (+1) month or year that has entries, or null at the end of the ledger. */
export function stepPeriod(months: EntryMonth[], period: ReportPeriod, dir: -1 | 1): ReportPeriod | null {
  if (period.kind === 'all' || period.kind === 'range') return null;
  if (period.kind === 'month') {
    const list = months.map((m) => m.month).sort(); // oldest first
    const at = list.indexOf(ym(period.year, period.month));
    const next = list[at + dir];
    return at < 0 || !next
      ? null
      : { kind: 'month', year: Number(next.slice(0, 4)), month: Number(next.slice(5)) };
  }
  const yearOf = (m: EntryMonth) =>
    period.kind === 'fy' ? financialYearOf(`${m.month}-01`) : Number(m.month.slice(0, 4));
  const years = [...new Set(months.map(yearOf))].sort((a, b) => a - b);
  const next = years[years.indexOf(period.year) + dir];
  return years.indexOf(period.year) < 0 || next == null ? null : { kind: period.kind, year: next };
}

/** The period to show when the kind switches: the latest month, year or financial year with entries. */
export function openPeriod(months: EntryMonth[], kind: ReportPeriod['kind'], today: string): ReportPeriod {
  return latestPeriod(
    kind,
    months.map((m) => `${m.month}-01`),
    today
  );
}

/** What "All time" covers, from the first month with entries to the last: "Dec 2025 – Sep 2026". */
export function monthSpan(months: EntryMonth[]): string {
  if (months.length === 0) return 'All time';
  const list = months.map((m) => m.month).sort();
  const name = (month: string) => `${MONTH_SHORT[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
  const first = name(list[0]);
  const last = name(list[list.length - 1]);
  return first === last ? first : `${first} – ${last}`;
}
