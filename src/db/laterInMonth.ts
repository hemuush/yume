import { addDaysToIsoDate } from '@/lib/date';
import { privateSummary } from '@/lib/privateSummary';
import { getPeriodSummary } from './reportsCore';

/** What is entered for after today, in this month: none of it has happened, so the month's figures wait for it. */
export interface LaterInMonth {
  incomeMinor: number;
  spentMinor: number;
  /** Net into savings; never below 0, as money to come out of them is not here yet. */
  savedMinor: number;
}

export const NOTHING_LATER: LaterInMonth = { incomeMinor: 0, spentMinor: 0, savedMinor: 0 };

export async function getLaterInMonth(today: string, hideSensitive = false): Promise<LaterInMonth> {
  const [y, m] = today.split('-').map(Number);
  const end = `${today.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  if (today >= end) return NOTHING_LATER;
  const summary = privateSummary(
    await getPeriodSummary({ start: addDaysToIsoDate(today, 1), end }),
    hideSensitive
  );
  return {
    incomeMinor: summary.incomeMinor,
    spentMinor: summary.expenseMinor,
    savedMinor: Math.max(0, summary.savingsContributionMinor),
  };
}
