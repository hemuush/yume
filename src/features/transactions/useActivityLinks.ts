import { useMemo, useEffect, type Dispatch, type SetStateAction } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { showAlert } from '@/components/AppDialog';
import { getTransactionById } from '@/db/transactions';
import type { Transaction } from '@/types';
import type { ActivityType } from './activityFilter';

// Read the initial route before starting the ledger, including cold links from Home.
export function useActivityRoute() {
  const { category, account, month, entry, view } = useLocalSearchParams<{
    category?: string;
    account?: string;
    month?: string;
    entry?: string;
    view?: string;
  }>();
  return useMemo(() => {
    const [year, index] = month && /^\d{4}-\d{2}$/.test(month) ? month.split('-').map(Number) : [0, 0];
    const start = index >= 1 && index <= 12 && year >= 1000 ? new Date(year, index - 1, 1) : null;
    const monthAnchor = start && start <= new Date() ? start : null;
    return { category, account, month, entry, view, monthAnchor };
  }, [category, account, month, entry, view]);
}

/**
 * What a link can ask of Activity: `?category=` (a category page's "See all") or `?account=` (Home's account sheet)
 * open it already filtered, with `?month=YYYY-MM`; a month alone (Home's "See all" on a past month) opens that
 * month; `?view=week` (Home's Activity) opens this week with nothing filtered, whatever was left from last time;
 * `?entry=` opens one entry's detail. Each is spent once it has been applied.
 */
export function useActivityLinks({
  linkParams,
  accountsLoaded,
  closeSearch,
  setFilterType,
  setFilterCategoryIds,
  setFilterAccountIds,
  setFilterLabel,
  setDirection,
  setAnchor,
  setViewScope,
  setDetailTx,
  onFresh,
}: {
  linkParams: ReturnType<typeof useActivityRoute>;
  /** An entry link waits until the accounts are in, so its detail can name them. */
  accountsLoaded: boolean;
  closeSearch: () => void;
  setFilterType: Dispatch<SetStateAction<ActivityType>>;
  setFilterCategoryIds: Dispatch<SetStateAction<string[]>>;
  setFilterAccountIds: Dispatch<SetStateAction<string[]>>;
  setFilterLabel: Dispatch<SetStateAction<string | undefined>>;
  setDirection: Dispatch<SetStateAction<-1 | 0 | 1>>;
  setAnchor: Dispatch<SetStateAction<Date>>;
  setViewScope: Dispatch<SetStateAction<'week' | 'month'>>;
  setDetailTx: Dispatch<SetStateAction<Transaction | null>>;
  /** This week was asked for as new: the screen drops what it keeps of its own (picked day, calendar, ticks). */
  onFresh: () => void;
}) {
  useEffect(() => {
    if (linkParams.view !== 'week') return;
    closeSearch();
    setFilterType('all');
    setFilterCategoryIds([]);
    setFilterAccountIds([]);
    setFilterLabel(undefined);
    setDirection(0);
    setViewScope('week');
    setAnchor(new Date());
    onFresh();
    router.setParams({ view: undefined });
  }, [
    linkParams.view,
    closeSearch,
    setFilterType,
    setFilterCategoryIds,
    setFilterAccountIds,
    setFilterLabel,
    setDirection,
    setViewScope,
    setAnchor,
    onFresh,
  ]);
  useEffect(() => {
    const { category, account, month, monthAnchor } = linkParams;
    // A month on its own (Home's "See all") opens that month; a bad one is dropped and the view
    // stays as it is.
    if (!category && !account) {
      if (!month) return;
      if (!monthAnchor) {
        router.setParams({ month: undefined });
        return;
      }
    }
    // A link shows its filter, not search results left open from before.
    closeSearch();
    setFilterType('all');
    setFilterCategoryIds(category ? [category] : []);
    setFilterAccountIds(account ? [account] : []);
    setFilterLabel(undefined);
    if (monthAnchor) {
      setDirection(0);
      setAnchor(monthAnchor);
      setViewScope('month');
    }
    router.setParams({ category: undefined, account: undefined, month: undefined });
  }, [
    linkParams,
    closeSearch,
    setFilterType,
    setFilterCategoryIds,
    setFilterAccountIds,
    setFilterLabel,
    setDirection,
    setAnchor,
    setViewScope,
  ]);
  useEffect(() => {
    if (!linkParams.entry || !accountsLoaded) return;
    let live = true;
    getTransactionById(linkParams.entry)
      .then((tx) => {
        if (!live) return;
        if (tx) {
          const [year, month] = tx.date.split('-').map(Number);
          closeSearch();
          setFilterType('all');
          setFilterCategoryIds([]);
          setFilterAccountIds([]);
          setFilterLabel(undefined);
          setDirection(0);
          setViewScope('month');
          setAnchor(new Date(year, month - 1, 1));
          setDetailTx(tx);
        } else showAlert('Entry unavailable', 'This entry may have been deleted.');
        router.setParams({ entry: undefined });
      })
      .catch(() => {
        if (live) {
          showAlert('Couldn’t open entry', 'Reopen it from Reports to retry.');
          router.setParams({ entry: undefined });
        }
      });
    return () => {
      live = false;
    };
  }, [
    linkParams.entry,
    accountsLoaded,
    closeSearch,
    setFilterType,
    setFilterCategoryIds,
    setFilterAccountIds,
    setFilterLabel,
    setDirection,
    setViewScope,
    setAnchor,
    setDetailTx,
  ]);
}
