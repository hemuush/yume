import { useCallback, useRef, useState } from 'react';
import { listAccounts, listCategories, listTransactions } from '@/db/ledger';
import { getRangeComparison, type PeriodComparison } from '@/db/reports';
import type { Account, Category, Transaction } from '@/types';
import { toLocalIsoDate } from '@/lib/date';
import { errorMessage } from '@/lib/errorMessage';
import { previousRangeFor } from './transactions.helpers';
import { keepIfEqual, reuseUnchanged } from '@/lib/stableData';
import { getDataVersion } from '@/db/dataVersion';

async function readComparison(
  range: Pick<LoadedPeriod, 'fromDate' | 'toDate'>,
  scope: LoadedPeriod['scope']
) {
  // Caught separately: the totals only feed the Spent figure and its change, so their failure must not
  // blank the list.
  try {
    const prev = previousRangeFor(range, scope, toLocalIsoDate(new Date()));
    return await getRangeComparison(
      { start: range.fromDate, end: range.toDate },
      { start: prev.fromDate, end: prev.toDate },
      scope
    );
  } catch {
    return null;
  }
}

/** The period the loaded entries and totals belong to. Empty dates until the first load lands. */
export interface LoadedPeriod {
  fromDate: string;
  toDate: string;
  scope: 'week' | 'month';
}

/**
 * What Activity shows of the ledger for one period: its entries, the accounts and categories they refer to, and the
 * totals against the period before. `load` fetches them; only the newest load may write, since paging week or month
 * quickly starts overlapping loads and an earlier one can finish last. First loads and refreshes land in one update,
 * so the spent figure never shows one period's figure under the next one's bars.
 */
export function useActivityLedger() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [comparison, setComparison] = useState<PeriodComparison | null>(null);
  // The totals query failed: the list still loaded, so show it (with a note) rather than the skeleton forever.
  const [comparisonFailed, setComparisonFailed] = useState(false);
  const [comparisonPending, setComparisonPending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The period the rows and totals on screen belong to: the pill moves at once, this catches up when the
  // period's data lands, and the spent figure and its bars follow it (never the pill).
  const [loadedPeriod, setLoadedPeriod] = useState<LoadedPeriod>(() => ({
    fromDate: '',
    toDate: '',
    scope: 'week',
  }));
  const loadSeq = useRef(0);
  const lastPeriod = useRef('');
  const pending = useRef<{ key: string; promise: Promise<boolean> } | null>(null);

  const read = useCallback(async (range: { fromDate: string; toDate: string }, scope: 'week' | 'month') => {
    const seq = ++loadSeq.current;
    const totals = readComparison(range, scope);
    let tx: Transaction[];
    let loadedAccounts: Account[];
    let loadedCategories: Category[];
    try {
      const [rows, accs, cats] = await Promise.all([
        listTransactions(range),
        listAccounts(true),
        listCategories(true),
      ]);
      if (seq !== loadSeq.current) return false;
      tx = rows;
      loadedAccounts = accs;
      loadedCategories = cats;
    } catch (e) {
      if (seq !== loadSeq.current) return false;
      // A transient DB failure otherwise left stale/empty data with no hint anything went wrong (as on
      // other tabs).
      setLoadError(errorMessage(e));
      setComparisonPending(false);
      return false;
    }
    const key = `${scope}:${range.fromDate}:${range.toDate}`;
    // A deliberate period step can show its rows progressively. On startup or
    // refresh, keep the prior snapshot intact until the comparison is settled.
    const stepping = !!lastPeriod.current && lastPeriod.current !== key;
    const publishRows = () => {
      lastPeriod.current = key;
      setLoadError(null);
      setAccounts((prev) => keepIfEqual(prev, loadedAccounts));
      setCategories((prev) => keepIfEqual(prev, loadedCategories));
      setTransactions((prev) => reuseUnchanged(prev, tx));
      setLoadedPeriod((prev) => keepIfEqual(prev, { ...range, scope }));
    };
    if (stepping) {
      publishRows();
      setComparison(null);
      setComparisonFailed(false);
      setComparisonPending(true);
    }
    const cmp = await totals;
    if (seq !== loadSeq.current) return false;
    if (!stepping) publishRows();
    setComparison((prev) => (cmp == null ? prev : keepIfEqual(prev, cmp)));
    setComparisonFailed(cmp == null);
    setComparisonPending(false);
    return cmp != null;
  }, []);

  const load = useCallback(
    (range: { fromDate: string; toDate: string }, scope: 'week' | 'month') => {
      const key = `${scope}:${range.fromDate}:${range.toDate}:${toLocalIsoDate(new Date())}:${getDataVersion()}`;
      if (pending.current?.key === key) return pending.current.promise;
      const promise = read(range, scope).finally(() => {
        if (pending.current?.promise === promise) pending.current = null;
      });
      pending.current = { key, promise };
      return promise;
    },
    [read]
  );

  return {
    transactions,
    accounts,
    categories,
    comparison,
    comparisonFailed,
    comparisonPending,
    loadError,
    loadedPeriod,
    load,
  };
}
