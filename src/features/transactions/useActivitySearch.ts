import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { getSearchTotals, searchTransactions, type SearchTotals } from '@/db/ledger';
import { getRecentSearches, setRecentSearches, RECENT_SEARCHES_KEPT } from '@/db/settings';
import type { Transaction } from '@/types';
import { SEARCH_MIN_CHARS, SEARCH_RESULT_LIMIT } from './searchLimits';

const NO_RESULTS: Transaction[] = [];
/** How many matched in all and what they add up to. The list still shows without it. */
async function readTotals(query: string, hideAmounts: boolean): Promise<SearchTotals | null> {
  try {
    return await getSearchTotals(query, undefined, hideAmounts);
  } catch (e) {
    console.warn('Search totals could not be read:', e);
    return null;
  }
}
// Fires the actual DB query this long after the last keystroke — typing
// "zomato" shouldn't run five separate queries for "z", "zo", "zom" ...
const SEARCH_DEBOUNCE_MS = 300;
/**
 * Activity's search. It is its own mode, not a filter: it queries the whole ledger, so the period nav, chart and
 * Filter (which only apply to the loaded range) step aside while it is active. The query runs a moment after the last
 * keystroke; only the newest query may write results, so one still in flight can never land under newer text.
 */
export function useActivitySearch(hideAmounts = false) {
  const [active, setActive] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [resultScope, setResultScope] = useState<{ query: string; hideAmounts: boolean } | null>(null);
  // More matched than the list shows (it holds the newest SEARCH_RESULT_LIMIT, and as many again per "Show more").
  const [capped, setCapped] = useState(false);
  const [totals, setTotals] = useState<SearchTotals | null>(null);
  const held = useRef(SEARCH_RESULT_LIMIT);
  /** The next batch could not be read; what was listed stays. */
  const [moreFailed, setMoreFailed] = useState(false);
  const addingMore = useRef(false);
  // Shared by the typing effect and edits/deletes made from a search result, so the list never shows a
  // stale or deleted row. Closing/clearing the box bumps it too.
  const seq = useRef(0);
  const run = useCallback(
    async (trimmed: string, { quiet = false }: { quiet?: boolean } = {}) => {
      const mine = ++seq.current;
      setFailed(false);
      setMoreFailed(false);
      if (trimmed.length < SEARCH_MIN_CHARS) {
        setResults([]);
        setCapped(false);
        setLoading(false);
        return;
      }
      if (!quiet) setLoading(true);
      const limit = held.current;
      try {
        // One more than the list holds: getting it back is how we know the list is not everything.
        const [found, sums] = await Promise.all([
          hideAmounts
            ? searchTransactions(trimmed, limit + 1, undefined, true)
            : searchTransactions(trimmed, limit + 1),
          readTotals(trimmed, hideAmounts),
        ]);
        if (mine === seq.current) {
          setResults(found.slice(0, limit));
          setCapped(found.length > limit);
          setTotals(sums);
          setResultScope({ query: trimmed, hideAmounts });
        }
      } catch {
        if (mine === seq.current && quiet) {
          held.current = Math.max(SEARCH_RESULT_LIMIT, limit - SEARCH_RESULT_LIMIT);
          setMoreFailed(true);
        } else if (mine === seq.current) {
          setResults([]);
          setCapped(false);
          setTotals(null);
          setFailed(true);
          setResultScope({ query: trimmed, hideAmounts });
        }
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    },
    [hideAmounts]
  );

  /** The next batch, under the ones already listed: nothing on screen is taken away while it loads. */
  const showMore = useCallback(
    async (trimmed: string) => {
      // A second tap while it loads would skip a batch.
      if (addingMore.current) return;
      addingMore.current = true;
      held.current += SEARCH_RESULT_LIMIT;
      await run(trimmed, { quiet: true });
      addingMore.current = false;
    },
    [run]
  );

  // Read through a ref by `refresh`: returning from the full add-transaction screen, or a save that doesn't leave
  // Activity, re-runs the query without re-running on every keystroke (that is the debounced effect below).
  const latest = useRef({ active, query });
  useEffect(() => {
    latest.current = { active, query };
  }, [active, query]);
  const refresh = useCallback(() => {
    if (latest.current.active) void run(latest.current.query.trim());
  }, [run]);

  // Debounced, cross-period text search — queries the whole ledger via
  // searchTransactions, independent of whatever week/month is loaded.
  useEffect(() => {
    if (!active) return;
    const trimmed = query.trim();
    // A new keystroke orphans any query still in flight, so its results can't land under the new text.
    seq.current++;
    held.current = SEARCH_RESULT_LIMIT;
    if (trimmed.length < SEARCH_MIN_CHARS) {
      setResults([]);
      setCapped(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    const handle = setTimeout(() => run(trimmed), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [active, query, run]);

  // Past searches (kept on the phone), shown before anything is typed; a search counts once it is
  // submitted or one of its results is opened.
  const [recent, setRecent] = useState<string[]>([]);
  // The latest list, so remembering a search computes from it and saves once, outside a state updater.
  const recentRef = useRef<string[]>([]);
  const showRecent = useCallback((list: string[]) => {
    recentRef.current = list;
    setRecent(list);
  }, []);
  const remember = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length < SEARCH_MIN_CHARS) return;
      const next = [
        trimmed,
        ...recentRef.current.filter((p) => p.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, RECENT_SEARCHES_KEPT);
      showRecent(next);
      void setRecentSearches(next).catch(() => {});
    },
    [showRecent]
  );
  const clearRecent = useCallback(() => {
    showRecent([]);
    void setRecentSearches([]).catch(() => {});
  }, [showRecent]);
  const open = useCallback(() => {
    setActive(true);
    getRecentSearches()
      .then(showRecent)
      .catch(() => {});
  }, [showRecent]);
  const close = useCallback(() => {
    seq.current++;
    setActive(false);
    setQuery('');
    setResults([]);
    setCapped(false);
    setTotals(null);
    setLoading(false);
    setResultScope(null);
  }, []);
  // The phone's back button (or gesture) leaves search, as Cancel does, instead of leaving the tab with it open.
  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        close();
        return true;
      });
      return () => sub.remove();
    }, [active, close])
  );

  const trimmed = query.trim();
  const matching = resultScope?.query === trimmed && resultScope.hideAmounts === hideAmounts;
  return {
    active,
    query,
    /** The text to search for, without the spaces around it. */
    trimmed,
    setQuery,
    results: matching ? results : NO_RESULTS,
    loading: loading || (active && trimmed.length >= SEARCH_MIN_CHARS && !matching),
    failed: matching && failed,
    capped: matching && capped,
    /** Null while searching, or when they could not be read. */
    totals: matching ? totals : null,
    showMore,
    moreFailed: matching && moreFailed,
    recent,
    open,
    close,
    run,
    refresh,
    remember,
    clearRecent,
  };
}
