/**
 * Where a running month is heading, as the parts of its income: what has gone, what is still due, what everyday
 * spending will likely take, and what is left. The estimate itself comes from monthPace.
 */
export interface Outlook {
  incomeMinor: number;
  spentMinor: number;
  stillDueMinor: number;
  everydayRestMinor: number;
  everydayPerDayMinor: number;
  daysLeft: number;
  /** Income less the month-end estimate; below zero when the month is heading past its income. */
  leftMinor: number;
  /** "2026-12-31" */
  monthEnd: string;
}

export function monthOutlook({
  today,
  incomeMinor,
  spentMinor,
  stillDueMinor,
  estimateMinor,
}: {
  today: string;
  incomeMinor: number;
  spentMinor: number;
  stillDueMinor: number;
  estimateMinor: number | null;
}): Outlook | null {
  if (estimateMinor == null || incomeMinor <= 0) return null;
  const [year, month, day] = today.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysLeft = daysInMonth - day;
  const everydayRestMinor = Math.max(0, estimateMinor - spentMinor - stillDueMinor);
  return {
    incomeMinor,
    spentMinor,
    stillDueMinor,
    everydayRestMinor,
    everydayPerDayMinor: daysLeft > 0 ? everydayRestMinor / daysLeft : 0,
    daysLeft,
    leftMinor: incomeMinor - estimateMinor,
    monthEnd: `${today.slice(0, 8)}${String(daysInMonth).padStart(2, '0')}`,
  };
}
