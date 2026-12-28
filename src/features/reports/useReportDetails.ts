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
import { keepIfEqual } from '@/lib/stableData';
import { isCustomWindow, windowRange, type ReportWindow } from '@/lib/period';
import type { Category } from '@/types';

/**
 * `next`, or `prev` when it holds the same rows read under the very same categories. An equal but older list of
 * categories is not enough: rows count as current only by the list they were read under.
 */
function keepRead<T extends { categories: Category[] }>(prev: T | null, next: T): T {
  return prev?.categories === next.categories ? keepIfEqual(prev, next) : next;
}

/** How many single expenses "Biggest spends" lists. */
export const BIGGEST_COUNT = 5;

export type CategoryGroup = 'category' | 'account';

/**
 * What Reports reads on top of a period's main load, each tied to what is open: the subcategories of the category picked in Breakdown, where the money went by account, and the
 * period's biggest single expenses. Each is fetched once the period's data has landed (`ready`), and again after each
 * fresh load of it (`version`), with what is on screen kept until the new rows land; results carry the key they were
 * fetched for, so one for another period, flow or filter is never shown in place of the current one.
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
  categories,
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
  /** As last read: which ones "Hide amounts" leaves out decides what the rows below may show. */
  categories: Category[];
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [retries, setRetries] = useState(0);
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
  // Each failure is forgotten only when its own read runs again or stops being needed: a failed list that nothing
  // reads again keeps its message and its Retry.
  useEffect(() => setError('largest', null), [cursorKey, hideAmounts, setError]);
  useEffect(() => setError('split', null), [cursorKey, selectedCat, flow, setError]);
  useEffect(() => setError('accounts', null), [cursorKey, hideAmounts, flow, group, setError]);

  // The picked category's subcategories.
  const [split, setSplit] = useState<{ key: string; id: string; items: CategoryBreakdownItem[] } | null>(
    null
  );
  const splitKey = `${cursorKey}|${flow}|${selectedCat}`;
  useEffect(() => {
    if (selectedCat == null || !ready) return;
    let live = true;
    getSubcategoryBreakdown(selectedCat, windowRange(cursor), flow)
      .then((items) => {
        if (!live) return;
        setSplit((prev) => keepIfEqual(prev, { key: splitKey, id: selectedCat, items }));
        setError('split', null);
      })
      .catch((e) => {
        if (live) setError('split', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [selectedCat, splitKey, cursor, flow, ready, version, retries, setError]);

  // Where the period's spending (or income) went, by account.
  const [accounts, setAccounts] = useState<{
    key: string;
    items: AccountBreakdownItem[];
    categories: Category[];
  } | null>(null);
  const accountsKey = `${cursorKey}|${flow}|${hideAmounts}`;
  useEffect(() => {
    if (group !== 'account' || !ready) return;
    let live = true;
    getAccountBreakdown(windowRange(cursor), flow, hideAmounts)
      .then((items) => {
        if (!live) return;
        setAccounts((prev) => keepRead(prev, { key: accountsKey, items, categories }));
        setError('accounts', null);
      })
      .catch((e) => {
        if (live) setError('accounts', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [group, cursor, flow, hideAmounts, accountsKey, categories, ready, version, retries, setError]);

  // The period's biggest single expenses, up to today (entries logged ahead aren't spent yet).
  const [largest, setLargest] = useState<{
    key: string;
    items: LargestExpense[];
    categories: Category[];
  } | null>(null);
  const largestKey = `${cursorKey}|${hideAmounts}`;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const r = windowRange(cursor);
    const today = toLocalIsoDate(new Date());
    getLargestExpenses({ start: r.start, end: r.end < today ? r.end : today }, BIGGEST_COUNT, hideAmounts)
      .then((items) => {
        if (!live) return;
        setLargest((prev) => keepRead(prev, { key: largestKey, items, categories }));
        setError('largest', null);
      })
      .catch((e) => {
        if (live) setError('largest', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [cursor, hideAmounts, largestKey, categories, ready, version, retries, setError]);

  // What Home's forecast is worked out from, so History projects the month still going exactly as Home does.
  const [pace, setPace] = useState<{
    hideAmounts: boolean;
    inputs: Awaited<ReturnType<typeof getMonthPaceInputs>>;
  } | null>(null);
  const monthInProgress = !isCustomWindow(cursor) && cursor.granularity === 'month' && cursor.offset === 0;
  useEffect(() => {
    if (!monthInProgress || !ready) return;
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
  }, [monthInProgress, hideAmounts, ready, version, retries]);

  // While amounts are hidden, rows read before a category was made private never stay up in their place.
  const current = <T extends { categories: Category[] }>(read: T | null) =>
    hideAmounts && read?.categories !== categories ? null : read;
  return {
    paceInputs: monthInProgress && pace?.hideAmounts === hideAmounts ? pace.inputs : null,
    errors,
    retry,
    split: split?.key === splitKey ? split : null,
    accounts: current(accounts),
    accountsKey,
    largest: current(largest),
    largestKey,
  };
}
