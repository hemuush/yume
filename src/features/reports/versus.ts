import { dayMonth } from '@/lib/dateLabels';
import { comparisonWindowRange, isCustomWindow, previousPeriodLabel, type ReportWindow } from '@/lib/period';

/** What a period is set against: "1 Nov to 22 Nov" for one in progress, else the period before by name. */
export function comparedWith(cursor: ReportWindow, inProgress: boolean): string {
  if (inProgress) {
    const range = comparisonWindowRange(cursor);
    const first = dayMonth(range.start);
    return range.start === range.end ? first : `${first} to ${dayMonth(range.end)}`;
  }
  return isCustomWindow(cursor) ? 'the period before' : previousPeriodLabel(cursor);
}
