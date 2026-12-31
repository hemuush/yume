import { useMemo } from 'react';
import type { PeriodComparison } from '@/db/reports';
import { parseLocalIsoDate } from '@/lib/date';
import { privateComparison } from '@/lib/privateSummary';
import type { Transaction } from '@/types';
import { countedEntries, netActivitySpend, weekCompareLabel, weekContaining } from './transactions.helpers';
import type { LoadedPeriod } from './useActivityLedger';

/** What the spent figure and the Insights sheet both say about the period shown. */
export function useActivityFigures({
  comparison,
  comparisonPending,
  comparisonFailed,
  hideAmounts,
  loadedPeriod,
  today,
  narrowedTransactions,
  narrowedTo,
}: {
  comparison: PeriodComparison | null;
  comparisonPending: boolean;
  comparisonFailed: boolean;
  hideAmounts: boolean;
  loadedPeriod: LoadedPeriod;
  /** YYYY-MM-DD. */
  today: string;
  narrowedTransactions: Transaction[];
  /** What the filters narrow the spending to, or null for all of it. */
  narrowedTo: string | null;
}) {
  const headline = useMemo(() => privateComparison(comparison, hideAmounts), [comparison, hideAmounts]);
  const scopedSpend = useMemo(
    () => netActivitySpend(countedEntries(narrowedTransactions, loadedPeriod.fromDate, today)),
    [narrowedTransactions, loadedPeriod.fromDate, today]
  );
  const unsettled = comparisonPending || comparisonFailed;
  const periodIsCurrent = today >= loadedPeriod.fromDate && today <= loadedPeriod.toDate;
  return {
    spentMinor: narrowedTo || !headline || unsettled ? scopedSpend : headline.current.expenseMinor,
    incomeMinor: unsettled ? 0 : (headline?.current.incomeMinor ?? 0),
    // How much more or less than the comparison period; the percent alone says little without a base.
    expenseChangeMinor:
      // A period still to come has only what is dated ahead, which says nothing against a finished one.
      !unsettled && loadedPeriod.fromDate <= today && headline && headline.expenseChangePct != null
        ? headline.current.expenseMinor - headline.previous.expenseMinor
        : null,
    compareLabel:
      loadedPeriod.scope === 'week' && loadedPeriod.fromDate
        ? weekCompareLabel(weekContaining(parseLocalIsoDate(loadedPeriod.fromDate)), today)
        : !periodIsCurrent
          ? 'the month before'
          : today < loadedPeriod.toDate
            ? 'same days last month'
            : 'last month',
    periodIsCurrent,
  };
}
