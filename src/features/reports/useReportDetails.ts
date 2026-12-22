import { useCallback, useEffect, useState } from 'react';
import {
  getSubcategoryBreakdown,
  getAccountBreakdown,
  type AccountBreakdownItem,
  type CategoryBreakdownItem,
} from '@/db/reports';
import { errorMessage } from '@/lib/errorMessage';
import { windowRange, type ReportWindow } from '@/lib/period';

export type CategoryGroup = 'category' | 'account';

/**
 * What Reports reads on top of a period's main load, each tied to what is open: the subcategories
 * of the category picked in Breakdown, and where the money went by account. Each is fetched once the period's data has landed (`ready`), and again after each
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
  const setError = useCallback((key: string, message: string | null) => {
    setErrors((old) => {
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
    if (selectedCat == null || !ready) return;
    let live = true;
    setSplit(null);
    getSubcategoryBreakdown(selectedCat, windowRange(cursor), flow)
      .then((items) => live && setSplit({ id: selectedCat, items }))
      .catch((e) => {
        if (live) setError('split', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [selectedCat, cursor, flow, ready, version, retries, setError]);

  // Where the period's spending (or income) went, by account.
  const [accounts, setAccounts] = useState<{ key: string; items: AccountBreakdownItem[] } | null>(null);
  const accountsKey = `${cursorKey}|${flow}|${hideAmounts}`;
  useEffect(() => {
    if (group !== 'account' || !ready) return;
    let live = true;
    setAccounts(null);
    getAccountBreakdown(windowRange(cursor), flow, hideAmounts)
      .then((items) => live && setAccounts({ key: accountsKey, items }))
      .catch((e) => {
        if (live) setError('accounts', errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [group, cursor, flow, hideAmounts, accountsKey, ready, version, retries, setError]);

  return {
    errors,
    retry,
    split,
    accounts,
    accountsKey,
  };
}
