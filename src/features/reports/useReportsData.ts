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
import {
  isCustomWindow,
  previousWindowRange,
  sameDaysRange,
  rangeDays,
  windowRange,
  type ReportWindow,
} from '@/lib/period';
import { keepIfEqual, useStableSet } from '@/lib/stableData';
import { useFreshness } from '@/hooks/useFreshness';
import { useLocalDayRefresh } from '@/hooks/useLocalDayRefresh';
import { usePrivacy } from '@/theme/PrivacyContext';
import type { Category, DateRange } from '@/types';
import { budgetCover, type BudgetCover } from './reportsInsights';

const NO_NAMES: string[] = [];
const NO_DAILY: DailyExpensePoint[] = [];
const NO_CHART_POINTS: never[] = [];

/** A period still going is set against the same days of the one before, or against all of it. */
export type ComparisonBasis = 'same' | 'whole';

/**
 * What Reports reads of the ledger for one period (a month, a year or a custom range): the comparison with the period
 * before, then the details used by the selected tab. Only the newest period load can land.
 * Reports reloads when it is shown after a write or a new day. `loadedKey` names the period and
 * privacy setting the data belongs to, so a page never shows one period's figures under another's name; `version`
 * counts the loads that landed, for what is fetched on top of them (the biggest spends, a category's subcategories).
 * Whatever a reload did not change stays the very same object.
 */
export function useReportsData(cursor: ReportWindow, basis: ComparisonBasis = 'same') {
  const { hideAmounts } = usePrivacy();
  const currency = getCachedCurrency();
  const [rawComparison, setComparison] = useState<PeriodComparison | null>(null);
  // With "hide savings & investment amounts" on, the sensitive categories are left out of every total, share and chart.
  const comparison = useMemo(
    () => privateComparison(rawComparison, hideAmounts),
    [rawComparison, hideAmounts]
  );
  // The range `comparison.previous` was read over, set with it so a label never names another one.
  const [prior, setPrior] = useState<{ range: DateRange; sameDays: boolean } | null>(null);
  const [savingsIds, setSavingsIds] = useState<ReadonlySet<string>>(new Set());
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [netWorthTrend, setNetWorthTrend] = useState<NetWorthPoint[]>([]);
  const [cashFlow, setCashFlow] = useState<CashFlowPoint[]>([]);
  const [catTracks, setCatTracks] = useState<CategoryTrack[]>([]);
  const [series, setSeries] = useState<{
    current: DailyExpensePoint[];
    previous: DailyExpensePoint[] | null;
  } | null>(null);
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
  const today = toLocalIsoDate(new Date());
  const activeRange = useMemo(() => windowRange(cursor, parseLocalIsoDate(today)), [cursor, today]);
  const requestKey = `${cursor.granularity}|${activeRange.start}|${activeRange.end}|${hideAmounts}|${currency}`;
  const ready = loadedKey === requestKey && comparison != null;
  const trendsKey = `${requestKey}|${today}`;
  const [trendsScope, setTrendsScope] = useState<{ key: string; categories: Category[] } | null>(null);
  const trendsReady =
    ready && trendsScope?.key === trendsKey && (!hideAmounts || trendsScope.categories === categories);
  // The daily totals, the month's budget and the starting-balance names: everything but Trends. They are read again with
  // every load, and what is on screen stays until the new ones land.
  const [section, setSection] = useState<{ key: string; version: number; categories: Category[] } | null>(
    null
  );
  const [failedSection, setFailedSection] = useState<{ key: string; message: string } | null>(null);
  const [failedTrends, setFailedTrends] = useState<{ key: string; message: string } | null>(null);
  const [trendsRetryCount, setTrendsRetryCount] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const sectionKey = `${version}:section`;
  const trendsFailKey = `${version}:trends`;
  const sectionCurrent = ready && section?.version === version;
  const sectionReady =
    ready && section?.key === requestKey && (!hideAmounts || section.categories === categories);
  const dailyRead = useRef<{ version: number; promise: Promise<DailyExpensePoint[]> } | null>(null);

  // Only the most recent load may write state — stepping periods quickly
  // starts overlapping loads, and an earlier one can finish last.
  const loadSeq = useRef(0);
  const load = useCallback(
    async (c: ReportWindow) => {
      const seq = ++loadSeq.current;
      const range = windowRange(c);
      try {
        setStatus('loading');
        const whole = previousWindowRange(c);
        const before = basis === 'same' ? sameDaysRange(range, whole, toLocalIsoDate(new Date())) : whole;
        const [cmp, cats, accs] = await Promise.all([
          getRangeComparison(range, before, isCustomWindow(c) ? 'month' : c.granularity),
          listCategories(true),
          listAccounts(true),
        ]);
        if (seq !== loadSeq.current) return false;
        setComparison((prev) => keepIfEqual(prev, cmp));
        setPrior((prev) => keepIfEqual(prev, { range: before, sameDays: before.end !== whole.end }));
        setLoadedKey(`${c.granularity}|${range.start}|${range.end}|${hideAmounts}|${currency}`);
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
    [basis, currency, hideAmounts]
  );

  // Even an everyday-only ledger can contain private income or spending that changes net worth.
  const allowNetWorth = !hideAmounts;
  // One read of the period's daily totals, shared by the section and Trends.
  const readDaily = useCallback(
    (range: DateRange) => {
      if (dailyRead.current?.version === version) return dailyRead.current.promise;
      const promise = getDailyExpenseTotals(range, hideAmounts, 'signed').catch((error: unknown) => {
        if (dailyRead.current?.promise === promise) dailyRead.current = null;
        throw error;
      });
      dailyRead.current = { version, promise };
      return promise;
    },
    [version, hideAmounts]
  );
  useEffect(() => {
    if (!ready || sectionCurrent) return;
    let active = true;
    const range = windowRange(cursor);
    void (async () => {
      const [dy, bud, prior] = await Promise.all([
        readDaily(range),
        cursor.granularity === 'month'
          ? listBudgetsForMonth(range.start.slice(0, 7), hideAmounts)
              .then(budgetCover)
              .catch(() => null)
          : Promise.resolve(null),
        getDailyExpenseTotals(previousWindowRange(cursor), hideAmounts, 'signed').catch(() => null),
      ]);
      const tidy = await findStartingBalances().catch(() => null);
      if (!active) return;
      setSeries((prev) => keepIfEqual(prev, { current: dy, previous: prior }));
      setDaily((prev) =>
        keepIfEqual(
          prev,
          dy.filter((d) => d.totalMinor > 0)
        )
      );
      setBudget((prev) => keepIfEqual(prev, bud));
      setStartingBalanceNames((prev) => keepIfEqual(prev, tidy?.map((g) => g.categoryName) ?? NO_NAMES));
      setSection({ key: requestKey, version, categories });
    })().catch((e) => {
      if (active) setFailedSection({ key: sectionKey, message: errorMessage(e) });
    });
    return () => {
      active = false;
    };
  }, [
    ready,
    sectionCurrent,
    cursor,
    hideAmounts,
    version,
    retryCount,
    sectionKey,
    readDaily,
    requestKey,
    categories,
  ]);
  // Trends are the slowest reads, so they load apart: the rest of the page is ready without them, and a failed
  // read here is retried on its own. They are read again with every load (`version`), and the charts already on
  // screen stay until the new ones land. Nothing here depends on a flag this effect sets, so it never restarts itself.
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const range = windowRange(cursor);
    void (async () => {
      const anchor = parseLocalIsoDate(range.end);
      const trendMonths =
        cursor.granularity === 'year'
          ? 12
          : isCustomWindow(cursor)
            ? Math.min(24, Math.max(7, Math.ceil(rangeDays(range) / 30.44)))
            : 7;
      const [nw, cf, ct] = await Promise.all([
        allowNetWorth ? getNetWorthTrend(trendMonths, anchor) : Promise.resolve([]),
        getMonthlyCashFlow(trendMonths, anchor, hideAmounts),
        getCategoryMonthlyTotals(trendMonths, anchor, hideAmounts),
      ]);
      if (!active) return;
      const thisMonth = toLocalIsoDate(new Date()).slice(0, 7);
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
    })().catch((e) => {
      if (active) setFailedTrends({ key: trendsFailKey, message: errorMessage(e) });
    });
    return () => {
      active = false;
    };
  }, [
    ready,
    cursor,
    hideAmounts,
    allowNetWorth,
    categories,
    trendsKey,
    trendsFailKey,
    version,
    trendsRetryCount,
  ]);
  const retryTrends = useCallback(() => {
    setFailedTrends(null);
    setTrendsRetryCount((n) => n + 1);
  }, []);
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
    today,
    range: activeRange,
    reload,
    hideAmounts,
    comparison,
    prior,
    savingsIds: useStableSet(savingsIds),
    trend: trendsReady ? trend : NO_CHART_POINTS,
    netWorthTrend: trendsReady && allowNetWorth ? netWorthTrend : NO_CHART_POINTS,
    cashFlow: trendsReady ? cashFlow : NO_CHART_POINTS,
    catTracks: trendsReady ? catTracks : NO_CHART_POINTS,
    trendsReady,
    series: sectionReady ? series : null,
    daily: sectionReady ? daily : NO_DAILY,
    budget: sectionReady ? budget : null,
    categories,
    startingBalanceNames: sectionReady ? startingBalanceNames : NO_NAMES,
    status,
    errorText,
    /** The data belongs to the period being asked for, and there is a comparison to show. */
    ready,
    sectionReady,
    sectionError:
      ready && !sectionCurrent && failedSection?.key === sectionKey ? failedSection.message : null,
    trendsError: ready && failedTrends?.key === trendsFailKey ? failedTrends.message : null,
    retryTrends,
    retrySection,
    version,
    load,
  };
}
