import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listAccounts, listCategories, listTransactions } from '@/db/ledger';
import {
  getPeriodSummary,
  getTodaySpend,
  getTodayEverydaySpend,
  getMonthPaceInputs,
  getStillToPayThisMonth,
  getCarryInMinor,
  getDailyExpenseTotals,
  type PeriodSummary,
} from '@/db/reports';
import { getDailySpendingGoal, getDefaultCurrency } from '@/db/settings';
import { privateSummary } from '@/lib/privateSummary';
import type { Account, Category, Transaction } from '@/types';
import { CURRENT_PERIOD, periodRange, type PeriodCursor } from '@/lib/period';
import { toLocalIsoDate } from '@/lib/date';
import { onTransactionsChanged } from '@/lib/dataEvents';
import { useFreshness } from '@/hooks/useFreshness';
import { useLocalDayRefresh } from '@/hooks/useLocalDayRefresh';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { errorMessage } from '@/lib/errorMessage';
import { keepFieldsIfEqual, keepIfEqual, reuseUnchanged } from '@/lib/stableData';
import { usePrivacy } from '@/theme/PrivacyContext';
import { loadReadyWraps, type ReadyWrap } from '@/features/wrap/wrapWindow';
import { loadNeedsYou } from './needsYouData';
import type { NeedsYouItem } from './needsYou';

/** The period's latest entries: only to light up the balance when one was just saved (JustAddedGlow). */
const RECENT_ROWS = 5;

const NO_DAILY: { date: string; totalMinor: number }[] = [];
const NO_WRAPS: ReadyWrap[] = [];
const NO_NEEDS: NeedsYouItem[] = [];

/**
 * What Home shows of the ledger, and keeping it current: everything the page reads, loaded for the period the cursor
 * is on, reloaded in place when an entry is saved elsewhere, when the day turns, and when Home is next shown after a
 * write. Whatever a reload did not change stays the very same object (`keepIfEqual`, `reuseUnchanged`), so the
 * sections of the page, which compare by identity, redraw only for what really moved.
 */
export function useHomeData(cursor: PeriodCursor) {
  const { hideAmounts } = usePrivacy();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [historyAccounts, setHistoryAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [rawSummary, setSummary] = useState<PeriodSummary | null>(null);
  // What earlier months left over (or, when negative, ran short by) — added to the period's own free-to-use.
  const [carryInMinor, setCarryInMinor] = useState(0);
  const summary = useMemo(
    () => rawSummary && privateSummary(rawSummary, hideAmounts),
    [rawSummary, hideAmounts]
  );
  // The default currency: Home's in-hand total counts only accounts in it.
  const [currency, setCurrency] = useState('INR');
  const [dailySpend, setDailySpend] = useState<{ date: string; totalMinor: number }[]>(NO_DAILY);
  // Both are always about today, not the browsed period (like Budgets/Goals above); `dailyGoal` stays
  // `null` (strip renders nothing) until the user sets one in Settings → Money.
  const [todaySpendMinor, setTodaySpendMinor] = useState(0);
  const [todayEverydayMinor, setTodayEverydayMinor] = useState(0);
  const [dailyGoalMinor, setDailyGoalMinor] = useState<number | null>(null);
  const [extras, setExtras] = useState<{
    hideAmounts: boolean;
    paceInputs: Awaited<ReturnType<typeof getMonthPaceInputs>> | null;
    readyWraps: ReadyWrap[];
  } | null>(null);
  const scopedExtras = extras?.hideAmounts === hideAmounts ? extras : null;
  // Unpaid EMIs and bills left this month, for the card's "Left after bills".
  const [stillToPayMinor, setStillToPayMinor] = useState(0);
  // What needs you (see needsYou.ts), most pressing first: Home's card shows the first few, the bell their count.
  const [needsYou, setNeedsYou] = useState<NeedsYouItem[]>(NO_NEEDS);
  // The period the on-screen figures belong to: `cursor` moves at once, this catches up once that month's data loads.
  const [loadedCursor, setLoadedCursor] = useState<PeriodCursor>(CURRENT_PERIOD);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedPrivacy, setLoadedPrivacy] = useState<boolean | null>(null);
  const [periodPrivacy, setPeriodPrivacy] = useState<boolean | null>(null);
  // Whether the optional reads (forecast, recaps) have run once: the first waits for the core figures to draw.
  const extrasLoaded = useRef(false);
  // Defaults ([], 0, null) look like a genuinely empty period, so the skeleton gates on this flag: set once
  // after the first `load()` (success or failure), never reset; later fetches update in place.
  const [loaded, setLoaded] = useState(false);

  // Quick period stepping starts overlapping loads that can finish out of order; only the latest may write
  // state, or last month's data lands under this month's label (periodSeq/fullSeq).
  const periodSeq = useRef(0);
  const fullSeq = useRef(0);
  // The cursor the latest period fetch was started for, so the effect below
  // only fires for a real change and never doubles up a full load.
  const fetchedCursor = useRef<PeriodCursor>(CURRENT_PERIOD);
  const cursorRef = useRef(cursor);
  useEffect(() => {
    cursorRef.current = cursor;
  });

  // Period figures and today's remaining amount commit together, so a month refresh cannot leave the daily strip stale.
  const fetchPeriod = useCallback(
    (c: PeriodCursor) => {
      const reference = new Date();
      const today = toLocalIsoDate(reference);
      const range = periodRange(c, reference);
      const daily =
        c.granularity === 'month'
          ? getDailyExpenseTotals(
              {
                start: range.start,
                end: c.offset === 0 ? today : range.end,
              },
              hideAmounts,
              undefined,
              'outgoing'
            )
          : Promise.resolve([]);
      return Promise.all([
        listTransactions({ fromDate: range.start, toDate: range.end, limit: RECENT_ROWS }),
        getPeriodSummary(range),
        getCarryInMinor(range.start, hideAmounts),
        daily,
        c.offset !== 0
          ? Promise.resolve(0)
          : c.granularity === 'month'
            ? daily.then((rows) => rows.find((row) => row.date === today)?.totalMinor ?? 0)
            : getTodaySpend(today, hideAmounts),
        c.offset !== 0 ? Promise.resolve(0) : getTodayEverydaySpend(today, hideAmounts),
      ]);
    },
    [hideAmounts]
  );

  // The period's own figures, as one update.
  const landPeriod = useCallback(
    (
      c: PeriodCursor,
      [tx, period, carry, daily, todaySpend, todayEveryday]: Awaited<ReturnType<typeof fetchPeriod>>
    ) => {
      setDailySpend((prev) => keepIfEqual(prev, daily));
      setTodaySpendMinor(todaySpend);
      setTodayEverydayMinor(todayEveryday);
      setRecent((prev) => reuseUnchanged(prev, tx));
      setSummary((prev) => keepIfEqual(prev, period));
      setCarryInMinor(carry);
      setLoadedCursor((prev) => keepIfEqual(prev, c));
      setPeriodPrivacy(hideAmounts);
    },
    [hideAmounts]
  );

  // Accounts and settings stay in place while the selected period reloads.
  const loadPeriod = useCallback(
    async (c: PeriodCursor) => {
      fetchedCursor.current = c;
      const seq = ++periodSeq.current;
      try {
        const period = await fetchPeriod(c);
        if (seq !== periodSeq.current) return;
        landPeriod(c, period);
        setLoadError(null);
        setLoaded(true);
      } catch (e) {
        if (seq === periodSeq.current) setLoadError(errorMessage(e));
      }
    },
    [fetchPeriod, landPeriod]
  );

  const load = useCallback(
    async (c: PeriodCursor) => {
      fetchedCursor.current = c;
      const pSeq = ++periodSeq.current;
      const fSeq = ++fullSeq.current;
      const firstExtrasLoad = !extrasLoaded.current;
      // Category privacy can change without flipping the toggle: drop what was read under the old setting.
      if (hideAmounts) setExtras(null);
      let periodWritten = false;
      let failed = false;
      try {
        const [period, accs, cats, dailyGoal, stillToPay, defaultCurrency] = await Promise.all([
          fetchPeriod(c),
          listAccounts(true),
          listCategories(true),
          getDailySpendingGoal(),
          getStillToPayThisMonth(undefined, hideAmounts),
          getDefaultCurrency(),
        ]);
        if (pSeq === periodSeq.current) {
          landPeriod(c, period);
          periodWritten = true;
        }
        if (fSeq !== fullSeq.current) return false;
        setHistoryAccounts((prev) => keepIfEqual(prev, accs));
        setAccounts((prev) =>
          keepIfEqual(
            prev,
            accs.filter((account) => !account.archived)
          )
        );
        setCategories((prev) => keepIfEqual(prev, cats));
        setDailyGoalMinor(dailyGoal);
        setStillToPayMinor(stillToPay);
        setCurrency(defaultCurrency);
        setLoadedPrivacy(hideAmounts);
        if (periodWritten) setLoaded(true);
        setLoadError(null);

        // On the initial load, give the core content a chance to render before queueing optional reads.
        if (firstExtrasLoad) {
          await new Promise<void>((resolve) => runWhenIdle(resolve));
          if (fSeq !== fullSeq.current) return false;
        }
        extrasLoaded.current = true;
        const supplemental = Promise.all([
          getMonthPaceInputs(undefined, hideAmounts).catch(() => null),
          loadReadyWraps(undefined, hideAmounts).catch(() => []),
        ]).then(([paceInputs, readyWraps]) => {
          if (fSeq === fullSeq.current)
            setExtras((prev) => keepFieldsIfEqual(prev, { hideAmounts, paceInputs, readyWraps }));
        });
        // Housekeeping scans do not gate the first useful financial content or the tab transition.
        runWhenIdle(() => {
          if (fSeq !== fullSeq.current) return;
          void loadNeedsYou()
            .then((needs) => {
              if (fSeq === fullSeq.current) setNeedsYou((prev) => keepIfEqual(prev, needs.shown));
            })
            .catch((error) => console.warn('Needs you refresh failed:', error));
        });
        await supplemental;
      } catch (e) {
        if (fSeq !== fullSeq.current) return false;
        // Guard the throw so a transient DB error shows a banner instead of
        // freezing stale data + a stuck pull-to-refresh spinner.
        failed = true;
        setLoadError(errorMessage(e));
      } finally {
        // Not "loaded" until a period's figures have landed, so the card never
        // shows an empty month for a moment — a newer period fetch sets it too.
        if (fSeq === fullSeq.current && (periodWritten || failed)) setLoaded(true);
      }
      return !failed && fSeq === fullSeq.current;
    },
    [hideAmounts, fetchPeriod, landPeriod]
  );
  // For what reloads Home in place for whatever period is showing now.
  const reload = useCallback(() => load(cursorRef.current), [load]);

  // Coming back to Home with nothing changed (no write, same day, same settings) shows what's already here
  // instead of re-running every query.
  const freshness = useFreshness();
  useLocalDayRefresh(() => {
    void load(cursorRef.current);
  }, true);
  // Whether Home is on screen: a save made elsewhere is picked up when Home is next focused (the write marks
  // it stale), so the change event only reloads in place while Home is showing.
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, [])
  );
  useFocusEffect(
    useCallback(() => {
      if (freshness.isFresh([load])) return;
      const started = freshness.start([load]);
      void load(cursorRef.current).then((ok) => {
        if (ok) freshness.commit(started);
      });
    }, [load, freshness])
  );
  // A save that doesn't leave Home (the + long-press sheet) — reload in place.
  useEffect(
    () =>
      onTransactionsChanged(() => {
        if (focused.current) void load(cursorRef.current);
      }),
    [load]
  );
  // A new month or year: just that period's figures.
  useEffect(() => {
    if (fetchedCursor.current !== cursor) void loadPeriod(cursor);
  }, [cursor, loadPeriod]);

  return {
    accounts,
    historyAccounts,
    categories,
    recent,
    summary,
    carryInMinor,
    currency,
    dailySpend,
    todaySpendMinor,
    todayEverydayMinor,
    dailyGoalMinor,
    paceInputs: scopedExtras?.paceInputs ?? null,
    stillToPayMinor,
    needsYou,
    readyWraps: scopedExtras?.readyWraps ?? NO_WRAPS,
    loadedCursor,
    loadError,
    loaded: loaded && loadedPrivacy === hideAmounts && periodPrivacy === hideAmounts,
    hideAmounts,
    load,
    reload,
  };
}
