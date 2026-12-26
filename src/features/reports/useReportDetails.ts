import { useCallback, useEffect, useState } from 'react';
import {
  getSubcategoryBreakdown,
  getAccountBreakdown,
  getLargestExpenses,
  getMonthPaceInputs,
  type LargestExpense,
  type AccountBreakdownItem,
  type CategoryBreakdownItem,
} from '@/db/reports';
import { toLocalIsoDate } from '@/lib/date';
import { errorMessage } from '@/lib/errorMessage';
import { isCustomWindow, windowRange, type ReportWindow } from '@/lib/period';

/** How many single expenses "Biggest spends" lists. */
export const BIGGEST_COUNT = 5;

export type CategoryGroup = 'category' | 'account';

/**
 * What Reports reads on top of a period's main load, each tied to what is open: the days of the category the heatmap
 * is narrowed to, the subcategories of the category picked in Breakdown, where the money went by account, and the
 * period's biggest single expenses. Each is fetched once the period's data has landed (`ready`), and again after each
 * fresh load of it (`version`); results carry the key they were fetched for, so one for another period, flow or filter
 * is never shown in place of the current one.
 */
export function useReportDetails({
  cursor,
  cursorKey,
  hideAmounts,
  ready,
  version,
  flow,
  group,
  selectedCat,
}: {
  cursor: ReportWindow;
  cursorKey: string;
  hideAmounts: boolean;
  /** The period's own data has landed. */
  ready: boolean;
  /** Counts the loads that landed. */
  version: number;
  flow: 'expense' | 'income';
  group: CategoryGroup;
  selectedCat: string | null;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [retries, setRetries] = useState(0);
  const overviewReady = ready;
  const breakdownReady = ready;
  const setError = useCallback((key: string, message: string | null) => {
    setErrors((old) => {
      if (!message && !(key in old)) return old;
      const next = { ...old };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  }, []);
  const retry = useCallback(() => {
    setErrors({});
    setRetries((n) => n + 1);
  }, []);
  useEffect(() => {
    setErrors({});
  }, [cursorKey, hideAmounts, selectedCat, flow, group]);

  // The picked category's subcategories.
  const [split, setSplit] = useState<{ id: string; items: CategoryBreakdownItem[] } | null>(null);
  useEffect(() => {
    if (selectedCat == null || !breakdownReady) return;
    let live = true;
    setSplit(null);
    getSubcategoryBreakdown(selectedCat, windowRange(cursor), flow)
      .then((items) => {
        if (!live) return;
        setSplit({ id: selectedCat, items });
        setError('split', null);
      })
      .catch((e) => {
        if (live) setError('split', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [selectedCat, cursor, flow, breakdownReady, version, retries, setError]);

  // Where the period's spending (or income) went, by account.
  const [accounts, setAccounts] = useState<{ key: string; items: AccountBreakdownItem[] } | null>(null);
  const accountsKey = `${cursorKey}|${flow}|${hideAmounts}`;
  useEffect(() => {
    if (group !== 'account' || !breakdownReady) return;
    let live = true;
    setAccounts(null);
    getAccountBreakdown(windowRange(cursor), flow, hideAmounts)
      .then((items) => {
        if (!live) return;
        setAccounts({ key: accountsKey, items });
        setError('accounts', null);
      })
      .catch((e) => {
        if (live) setError('accounts', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [group, cursor, flow, hideAmounts, accountsKey, breakdownReady, version, retries, setError]);

  // The period's biggest single expenses, up to today (entries logged ahead aren't spent yet).
  const [largest, setLargest] = useState<{ key: string; items: LargestExpense[] } | null>(null);
  const largestKey = `${cursorKey}|${hideAmounts}`;
  useEffect(() => {
    if (!overviewReady) return;
    let live = true;
    setLargest(null);
    const r = windowRange(cursor);
    const today = toLocalIsoDate(new Date());
    getLargestExpenses({ start: r.start, end: r.end < today ? r.end : today }, BIGGEST_COUNT, hideAmounts)
      .then((items) => {
        if (!live) return;
        setLargest({ key: largestKey, items });
        setError('largest', null);
      })
      .catch((e) => {
        if (live) setError('largest', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [cursor, hideAmounts, largestKey, overviewReady, version, retries, setError]);

  // What Home's forecast is worked out from, so History projects the month still going exactly as Home does.
  const [pace, setPace] = useState<{
    hideAmounts: boolean;
    inputs: Awaited<ReturnType<typeof getMonthPaceInputs>>;
  } | null>(null);
  const monthInProgress = !isCustomWindow(cursor) && cursor.granularity === 'month' && cursor.offset === 0;
  useEffect(() => {
    if (!monthInProgress || !breakdownReady) return;
    let live = true;
    getMonthPaceInputs(undefined, hideAmounts)
      .then((inputs) => {
        if (live) setPace({ hideAmounts, inputs });
      })
      // As on Home: without its inputs there is simply no forecast.
      .catch(() => {
        if (live) setPace(null);
      });
    return () => {
      live = false;
    };
  }, [monthInProgress, hideAmounts, breakdownReady, version, retries]);

  return {
    paceInputs: monthInProgress && pace?.hideAmounts === hideAmounts ? pace.inputs : null,
    errors,
    retry,
    split,
    accounts,
    accountsKey,
    largest,
    largestKey,
  };
}
