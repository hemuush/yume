import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  getRangeComparison,
  getNetWorthTrend,
  getMonthlyCashFlow,
  getCategoryMonthlyTotals,
  getDailyExpenseTotals,
  type PeriodComparison,
  type CashFlowPoint,
  type CategoryTrack,
  type TrendPoint,
  type NetWorthPoint,
  type DailyExpensePoint,
} from '@/db/reports';
import { listCategories, listAccounts } from '@/db/ledger';
import { listBudgetsForMonth } from '@/db/budgets';
import { getCachedCurrency } from '@/db/currencyCache';
import { findStartingBalances } from '@/db/tidyUp';
import { savingsAccountIdsOf } from '@/lib/account';
import { privateComparison } from '@/lib/privateSummary';
import { parseLocalIsoDate, toLocalIsoDate } from '@/lib/date';
import { errorMessage } from '@/lib/errorMessage';
import { onTransactionsChanged } from '@/lib/dataEvents';
import { isCustomWindow, previousWindowRange, rangeDays, windowRange, type ReportWindow } from '@/lib/period';
import { keepIfEqual, useStableSet } from '@/lib/stableData';
import { useFreshness } from '@/hooks/useFreshness';
import { useLocalDayRefresh } from '@/hooks/useLocalDayRefresh';
import { usePrivacy } from '@/theme/PrivacyContext';
import type { Category } from '@/types';
import { budgetCover, type BudgetCover } from './reportsInsights';
import type { ReportTab } from './ReportControls';

const NO_NAMES: string[] = [];
const NO_DAILY: DailyExpensePoint[] = [];
const NO_CHART_POINTS: never[] = [];

/**
 * What Reports reads of the ledger for one period (a month, a year or a custom range): the comparison with the period
 * before, then the details used by the selected tab. Only the newest period load can land.
 * Reports reloads when it is shown after a write or a new day. `loadedKey` names the period and
 * privacy setting the data belongs to, so a page never shows one period's figures under another's name; `version`
 * counts the loads that landed, for what is fetched on top of them (the biggest spends, a category's subcategories).
 * Whatever a reload did not change stays the very same object.
 */
export function useReportsData(
  cursor: ReportWindow,
  { onLoadStart, tab = 'all' }: { onLoadStart?: () => void; tab?: ReportTab | 'all' } = {}
) {
  const { hideAmounts } = usePrivacy();
  const currency = getCachedCurrency();
  const [rawComparison, setComparison] = useState<PeriodComparison | null>(null);
  // With "hide savings & investment amounts" on, the sensitive categories are left out of every total, share and chart.
  const comparison = useMemo(
    () => privateComparison(rawComparison, hideAmounts),
    [rawComparison, hideAmounts]
  );
  const [savingsIds, setSavingsIds] = useState<ReadonlySet<string>>(new Set());
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [netWorthTrend, setNetWorthTrend] = useState<NetWorthPoint[]>([]);
  const [cashFlow, setCashFlow] = useState<CashFlowPoint[]>([]);
  const [catTracks, setCatTracks] = useState<CategoryTrack[]>([]);
  const [daily, setDaily] = useState<DailyExpensePoint[]>([]);
  // The month's total budget when there is one.
  const [budget, setBudget] = useState<BudgetCover | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  // Categories Tidy up reads as starting balances logged as income: the
  // Income view points at Tidy up when one of them makes up most of it.
  const [startingBalanceNames, setStartingBalanceNames] = useState<string[]>(NO_NAMES);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const requestKey = `${JSON.stringify(cursor)}|${hideAmounts}|${currency}`;
  const ready = loadedKey === requestKey && comparison != null;
  const trendsKey = `${requestKey}|${toLocalIsoDate(new Date())}`;
  const [trendsScope, setTrendsScope] = useState<{ key: string; categories: Category[] } | null>(null);
  const trendsReady =
    ready && trendsScope?.key === trendsKey && (!hideAmounts || trendsScope.categories === categories);
  const [sectionVersions, setSectionVersions] = useState<Partial<Record<ReportTab | 'all', number>>>({});
  const [failedSection, setFailedSection] = useState<{ key: string; message: string } | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const sectionKey = `${version}:${tab}`;
  const sectionReady = ready && sectionVersions[tab] === version;
  const dailyRead = useRef<{ version: number; promise: Promise<DailyExpensePoint[]> } | null>(null);

  const startRef = useRef(onLoadStart);
  useEffect(() => {
    startRef.current = onLoadStart;
  });
  // Only the most recent load may write state — stepping periods quickly
  // starts overlapping loads, and an earlier one can finish last.
  const loadSeq = useRef(0);
  const load = useCallback(
    async (c: ReportWindow) => {
      const seq = ++loadSeq.current;
      startRef.current?.();
      const range = windowRange(c);
      try {
        setStatus('loading');
        const [cmp, cats, accs] = await Promise.all([
          getRangeComparison(range, previousWindowRange(c), isCustomWindow(c) ? 'month' : c.granularity),
          listCategories(true),
          listAccounts(true),
        ]);
        if (seq !== loadSeq.current) return false;
        setComparison((prev) => keepIfEqual(prev, cmp));
        setLoadedKey(`${JSON.stringify(c)}|${hideAmounts}|${currency}`);
        setSavingsIds(savingsAccountIdsOf(accs));
        setCategories((prev) => keepIfEqual(prev, cats));
        setVersion((n) => n + 1);
        setStatus('ready');
        setErrorText(null);
        return true;
      } catch (e) {
        if (seq !== loadSeq.current) return false;
        setErrorText(errorMessage(e));
        setStatus('error');
        return false;
      }
    },
    [currency, hideAmounts]
  );

  // Even an everyday-only ledger can contain private income or spending that changes net worth.
  const allowNetWorth = !hideAmounts;
  useEffect(() => {
    // The page loads in one go, but Trends (the slowest reads) must not hold back the rest: the section is ready once
    // the daily and category reads land, and a failed Trends read is retried on its own.
    if (!ready || (sectionReady && (tab !== 'all' || trendsReady))) return;
    let active = true;
    const range = windowRange(cursor);
    const readDaily = () => {
      if (dailyRead.current?.version === version) return dailyRead.current.promise;
      const promise = getDailyExpenseTotals(range, hideAmounts).catch((error: unknown) => {
        if (dailyRead.current?.promise === promise) dailyRead.current = null;
        throw error;
      });
      dailyRead.current = { version, promise };
      return promise;
    };
    const loadSection = async () => {
      if (tab === 'days' || tab === 'all') {
        const [dy, bud] = await Promise.all([
          readDaily(),
          cursor.granularity === 'month'
            ? listBudgetsForMonth(range.start.slice(0, 7), hideAmounts)
                .then(budgetCover)
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!active) return;
        setDaily((prev) => keepIfEqual(prev, dy));
        setBudget((prev) => keepIfEqual(prev, bud));
      }
      if (tab === 'cats' || tab === 'all') {
        const tidy = await findStartingBalances().catch(() => null);
        if (!active) return;
        setStartingBalanceNames((prev) => keepIfEqual(prev, tidy?.map((g) => g.categoryName) ?? NO_NAMES));
      }
      if (tab === 'all') setSectionVersions((prev) => ({ ...prev, all: version }));
      if (tab === 'trends' || tab === 'all') {
        const anchor = parseLocalIsoDate(range.end);
        const trendMonths =
          cursor.granularity === 'year'
            ? 12
            : isCustomWindow(cursor)
              ? Math.min(24, Math.max(7, Math.ceil(rangeDays(range) / 30.44)))
              : 7;
        const [dy, nw, cf, ct] = await Promise.all([
          readDaily(),
          allowNetWorth ? getNetWorthTrend(trendMonths, anchor) : Promise.resolve([]),
          getMonthlyCashFlow(trendMonths, anchor, hideAmounts),
          getCategoryMonthlyTotals(trendMonths, anchor, hideAmounts),
        ]);
        if (!active) return;
        const thisMonth = toLocalIsoDate(new Date()).slice(0, 7);
        setDaily((prev) => keepIfEqual(prev, dy));
        setTrend((prev) =>
          keepIfEqual(
            prev,
            cf.map(({ label, expenseMinor, recorded, month }) => ({
              label,
              totalMinor: expenseMinor,
              recorded,
              month,
            }))
          )
        );
        setNetWorthTrend((prev) =>
          keepIfEqual(
            prev,
            nw.map((p, i) => ({
              ...p,
              month: cf[i]?.month,
              recorded: !cf[i]?.month || cf[i].month! <= thisMonth,
            }))
          )
        );
        setCashFlow((prev) => keepIfEqual(prev, cf));
        const lastElapsed = cf.findLastIndex((p) => !p.month || p.month <= thisMonth);
        setCatTracks((prev) =>
          keepIfEqual(
            prev,
            ct.map((p) => ({ ...p, totalsMinor: p.totalsMinor.slice(0, lastElapsed + 1) }))
          )
        );
        setTrendsScope({ key: trendsKey, categories });
      }
      setSectionVersions((prev) => ({ ...prev, [tab]: version }));
    };
    void loadSection().catch((e) => {
      if (active) setFailedSection({ key: sectionKey, message: errorMessage(e) });
    });
    return () => {
      active = false;
    };
  }, [
    allowNetWorth,
    categories,
    cursor,
    hideAmounts,
    ready,
    retryCount,
    sectionKey,
    sectionReady,
    tab,
    trendsKey,
    trendsReady,
    version,
  ]);
  const retrySection = useCallback(() => {
    setFailedSection(null);
    setRetryCount((n) => n + 1);
  }, []);
  // Coming back with nothing written since this period loaded (same day): what's shown is current.
  const freshness = useFreshness();
  const reload = useCallback(async () => {
    const started = freshness.start([load, cursor]);
    const ok = await load(cursor);
    if (ok) freshness.commit(started);
    return ok;
  }, [cursor, freshness, load]);
  useLocalDayRefresh(() => {
    void reload();
  });
  useFocusEffect(useCallback(() => onTransactionsChanged(() => void reload()), [reload]));
  useFocusEffect(
    useCallback(() => {
      if (freshness.isFresh([load, cursor])) return;
      void reload();
    }, [load, cursor, freshness, reload])
  );
  useEffect(
    () => () => {
      ++loadSeq.current;
    },
    []
  );
  return {
    reload,
    hideAmounts,
    comparison,
    savingsIds: useStableSet(savingsIds),
    trend: trendsReady ? trend : NO_CHART_POINTS,
    netWorthTrend: trendsReady && allowNetWorth ? netWorthTrend : NO_CHART_POINTS,
    cashFlow: trendsReady ? cashFlow : NO_CHART_POINTS,
    catTracks: trendsReady ? catTracks : NO_CHART_POINTS,
    trendsReady,
    daily:
      ready && (sectionVersions.days === version || sectionVersions.trends === version) ? daily : NO_DAILY,
    budget: ready && sectionVersions.days === version ? budget : null,
    categories,
    startingBalanceNames: ready && sectionVersions.cats === version ? startingBalanceNames : NO_NAMES,
    status,
    errorText,
    /** The data belongs to the period being asked for, and there is a comparison to show. */
    ready,
    sectionReady,
    sectionError:
      ready && (!sectionReady || !trendsReady) && failedSection?.key === sectionKey
        ? failedSection.message
        : null,
    retrySection,
    version,
    load,
  };
}
