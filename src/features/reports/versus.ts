import type { PeriodComparison } from '@/db/reports';
import { dayMonth } from '@/lib/dateLabels';
import { formatMoneyDisplay } from '@/lib/money';
import { comparisonWindowRange, isCustomWindow, previousPeriodLabel, type ReportWindow } from '@/lib/period';
import { roundedMinor } from '@/lib/round';

/** "₹4,500 more spent than 1 Nov to 22 Nov", and the same for income when it moved. */
export function versusLines({
  cursor,
  inProgress,
  current,
  previous,
}: {
  cursor: ReportWindow;
  inProgress: boolean;
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
}): string[] {
  let than: string;
  if (inProgress) {
    const range = comparisonWindowRange(cursor);
    than = `${dayMonth(range.start)} to ${dayMonth(range.end)}`;
  } else {
    than = isCustomWindow(cursor) ? 'the period before' : previousPeriodLabel(cursor);
  }
  const line = (now: number, before: number, verb: string) => {
    const diff = roundedMinor(now) - roundedMinor(before);
    if (before <= 0 || diff === 0) return null;
    return `${formatMoneyDisplay(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} ${verb} than ${than}`;
  };
  return [
    line(current.expenseMinor, previous.expenseMinor, 'spent'),
    line(current.incomeMinor, previous.incomeMinor, 'earned'),
  ].filter((l): l is string => l != null);
}
