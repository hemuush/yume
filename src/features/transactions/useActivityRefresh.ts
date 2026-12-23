import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useFreshness } from '@/hooks/useFreshness';
import { useLocalDayRefresh } from '@/hooks/useLocalDayRefresh';
import { onTransactionsChanged } from '@/lib/dataEvents';

/**
 * When Activity reads the ledger: once in the background before its first visit, on focus if anything can have
 * changed, whenever the period changes, after a save made over it, and on a pull or a retry.
 */
export function useActivityRefresh({
  load,
  fromDate,
  toDate,
  viewScope,
  syncDay,
  refreshSearch,
}: {
  load: (range: { fromDate: string; toDate: string }, scope: 'week' | 'month') => Promise<boolean>;
  fromDate: string;
  toDate: string;
  viewScope: 'week' | 'month';
  /** Catches up with the date; true when that moved the period, which then reads by itself. */
  syncDay: () => boolean;
  refreshSearch: () => void;
}) {
  const freshness = useFreshness();
  useLocalDayRefresh(() => {
    // A new period triggers its own read via the focus effect.
    syncDay();
  });
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, [])
  );
  // Nothing written since this period last loaded (and it's the same day): what's shown is current.
  const loadIfStale = useCallback(() => {
    const deps = [load, fromDate, toDate, viewScope];
    if (freshness.isFresh(deps)) return;
    const started = freshness.start(deps);
    void load({ fromDate, toDate }, viewScope).then((ok) => {
      if (ok) freshness.commit(started);
    });
  }, [load, fromDate, toDate, viewScope, freshness]);
  // Built in the background before its first visit (the tabs layout preloads it): load then, so the first tap shows
  // the finished list, not placeholders.
  const loadIfStaleRef = useRef(loadIfStale);
  useEffect(() => {
    loadIfStaleRef.current = loadIfStale;
  }, [loadIfStale]);
  // The tab was already mounted at idle. Start its reads now. A focus during
  // the same read shares the in-flight request in useActivityLedger.
  useEffect(() => {
    if (!focused.current) loadIfStaleRef.current();
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (syncDay()) return;
      loadIfStale();
      // Returning from the full add-transaction screen (edit/delete of a row opened from search): re-run
      // the query so the list doesn't show the row as it was before.
      refreshSearch();
    }, [loadIfStale, refreshSearch, syncDay])
  );
  // A save that doesn't leave this screen (the + long-press sheet) — reload in place.
  useEffect(
    () =>
      onTransactionsChanged(() => {
        if (!focused.current) return;
        void load({ fromDate, toDate }, viewScope);
        refreshSearch();
      }),
    [load, fromDate, toDate, viewScope, refreshSearch]
  );

  const reload = () => load({ fromDate, toDate }, viewScope);
  const [refreshing, setRefreshing] = useState(false);
  const pullToRefresh = async () => {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  };
  return { reload, refreshing, pullToRefresh };
}
