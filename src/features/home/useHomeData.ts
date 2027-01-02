import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listAccounts, listCategories, listTransactions } from '@/db/ledger';
import { listLoans, getLoanProgress } from '@/db/loans';
import { listCardCycles } from '@/db/cardCycles';
import { listExpectedRefunds, type ExpectedRefund } from '@/db/refundTracking';
import { listRecurringRules } from '@/db/recurring';
import {
  getPeriodSummary,
  getTodaySpend,
  getTodayEverydaySpend,
  getMonthPaceInputs,
  getStillToPayThisMonth,
  getStillToPayParts,
  getSetAside,
  getCarryInMinor,
  getOlderMoney,
  getDailyExpenseTotals,
  getDailyGoalStreakSeries,
  type OlderMoney,
  type SetAside,
  type PeriodSummary,
} from '@/db/reports';
import { getLaterInMonth, NOTHING_LATER, type LaterInMonth } from '@/db/laterInMonth';
import { getUserName, getDailySpendingGoal, getDefaultCurrency } from '@/db/settings';
import { savingsAccountIdsOf } from '@/lib/account';
import { privateSummary, isSavingsEntry } from '@/lib/privateSummary';
import type { Account, Category, Transaction, Loan, RecurringRule } from '@/types';
import { CURRENT_PERIOD, periodRange, type PeriodCursor } from '@/lib/period';
import { toLocalIsoDate } from '@/lib/date';
import { onTransactionsChanged } from '@/lib/dataEvents';
import { useFreshness } from '@/hooks/useFreshness';
import { useLocalDayRefresh } from '@/hooks/useLocalDayRefresh';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { errorMessage } from '@/lib/errorMessage';
import { keepFieldsIfEqual, keepIfEqual, reuseUnchanged } from '@/lib/stableData';
import { usePrivacy } from '@/theme/PrivacyContext';
import type { AccountShortfall } from '@/features/plan/accountShortfalls';
import { loadActivityPeek, type ActivityPeek } from './homeActivity';
import { loadNeedsYou } from './needsYouData';
import { spendBarsStart } from './spendBarData';

/** Home shows this many of the period's latest entries; fetch no more than that. */
const RECENT_ROWS = 5;

const NO_OLDER_MONEY: OlderMoney = { usedMinor: 0, leftMinor: 0 };

const NOTHING_SET_ASIDE: SetAside = { goalsMinor: 0, comingMinor: 0 };

const NO_DAILY: { date: string; totalMinor: number }[] = [];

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
  const [loans, setLoans] = useState<Loan[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [rawSummary, setSummary] = useState<PeriodSummary | null>(null);
  // What earlier months left over (or, when negative, ran short by) — added to the period's own free-to-use.
  const [carryInMinor, setCarryInMinor] = useState(0);
  // Money you had before Yume: what this period's savings used of it, and what is left.
  const [olderMoney, setOlderMoney] = useState<OlderMoney>(NO_OLDER_MONEY);
  // Entries of this month dated after today.
  const [later, setLater] = useState<LaterInMonth>(NOTHING_LATER);
  const summary = useMemo(
    () => rawSummary && privateSummary(rawSummary, hideAmounts),
    [rawSummary, hideAmounts]
  );
  const [loanProgress, setLoanProgress] = useState<Awaited<ReturnType<typeof getLoanProgress>>>([]);
  const [cardBills, setCardBills] = useState<Awaited<ReturnType<typeof listCardCycles>>>([]);
  // The Activity tile's week and latest entries; null until read, and then always about today.
  const [activity, setActivity] = useState<ActivityPeek | null>(null);
  // The default currency: Home's in-hand total counts only accounts in it.
  const [currency, setCurrency] = useState('INR');
  const [refunds, setRefunds] = useState<ExpectedRefund[]>([]);
  const [refundError, setRefundError] = useState(false);
  const [dailySpend, setDailySpend] = useState<{ date: string; totalMinor: number }[]>(NO_DAILY);
  // Both are always about today, not the browsed period; `dailyGoalMinor` stays `null` until the user sets one
  // from Home's Today row (which then invites them to).
  const [todaySpendMinor, setTodaySpendMinor] = useState(0);
  const [todayEverydayMinor, setTodayEverydayMinor] = useState(0);
  const [dailyGoalMinor, setDailyGoalMinor] = useState<number | null>(null);
  const [extras, setExtras] = useState<{
    hideAmounts: boolean;
    /** Days in a row under the daily goal, read after the first paint. */
    streak: number | null;
    paceInputs: Awaited<ReturnType<typeof getMonthPaceInputs>> | null;
  } | null>(null);
  const scopedExtras = extras?.hideAmounts === hideAmounts ? extras : null;
  // Unpaid EMIs and bills left this month, for the card's "Left after bills".
  const [stillToPayMinor, setStillToPayMinor] = useState(0);
  // Reserved for goals, and SIPs still to come: in the account, but not free.
  const [setAside, setSetAside] = useState<SetAside>(NOTHING_SET_ASIDE);
  const [stillToPayParts, setStillToPayParts] = useState<Awaited<
    ReturnType<typeof getStillToPayParts>
  > | null>(null);
  // How many things need you (see needsYou.ts): the bell shows the count and opens the list. Only the count is held,
  // so a refresh that found the same number redraws nothing.
  const [shortfalls, setShortfalls] = useState<AccountShortfall[]>([]);
  const [needsYouCount, setNeedsYouCount] = useState(0);
  const [userName, setUserNameState] = useState<string | null>(null);
  // The period the on-screen figures belong to: `cursor` moves at once, this catches up once that month's data loads.
  const [loadedCursor, setLoadedCursor] = useState<PeriodCursor>(CURRENT_PERIOD);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [comingUpError, setComingUpError] = useState(false);
  const [loadedPrivacy, setLoadedPrivacy] = useState<boolean | null>(null);
  const [periodPrivacy, setPeriodPrivacy] = useState<boolean | null>(null);
  const [comingUpPrivacy, setComingUpPrivacy] = useState<boolean | null>(null);
  const lastComingUpPrivacy = useRef<boolean | null>(null);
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
      const whole = periodRange(c, reference);
      // This month counts up to today, like the accounts; what is entered for later is shown apart.
      const thisMonth = c.granularity === 'month' && c.offset === 0;
      const range = thisMonth ? { start: whole.start, end: today } : whole;
      const daily =
        c.granularity === 'month'
          ? getDailyExpenseTotals(
              {
                start: c.offset === 0 ? spendBarsStart(today) : whole.start,
                end: c.offset === 0 ? today : whole.end,
              },
              hideAmounts,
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
        getOlderMoney(range, hideAmounts),
        thisMonth ? getLaterInMonth(today, hideAmounts) : Promise.resolve(NOTHING_LATER),
      ]);
    },
    [hideAmounts]
  );

  // The period's own figures, as one update.
  const landPeriod = useCallback(
    (
      c: PeriodCursor,
      [tx, period, carry, daily, todaySpend, todayEveryday, older, later]: Awaited<
        ReturnType<typeof fetchPeriod>
      >
    ) => {
      setDailySpend((prev) => keepIfEqual(prev, daily));
      setTodaySpendMinor(todaySpend);
      setTodayEverydayMinor(todayEveryday);
      setRecent((prev) => reuseUnchanged(prev, tx));
      setSummary((prev) => keepIfEqual(prev, period));
      setCarryInMinor(carry);
      setOlderMoney((prev) => keepIfEqual(prev, older));
      setLater((prev) => keepIfEqual(prev, later));
      setLoadedCursor((prev) => keepIfEqual(prev, c));
      setPeriodPrivacy(hideAmounts);
    },
    [hideAmounts]
  );

  // Accounts, loans and settings stay in place while the selected period reloads.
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
      const firstUpcomingLoad = lastComingUpPrivacy.current === null;
      if (hideAmounts) {
        // Category privacy can change without flipping the toggle.
        lastComingUpPrivacy.current = null;
        setComingUpPrivacy(null);
        setExtras(null);
      }
      let periodWritten = false;
      let failed = false;
      try {
        const [period, accs, cats, name, dailyGoal, stillToPay, defaultCurrency, aside] = await Promise.all([
          fetchPeriod(c),
          listAccounts(true),
          listCategories(true),
          getUserName(),
          getDailySpendingGoal(),
          getStillToPayThisMonth(undefined, hideAmounts),
          getDefaultCurrency(),
          getSetAside(undefined, hideAmounts),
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
        setUserNameState(name);
        setDailyGoalMinor(dailyGoal);
        setStillToPayMinor(stillToPay);
        setSetAside((prev) => keepIfEqual(prev, aside));
        setCurrency(defaultCurrency);
        setLoadedPrivacy(hideAmounts);
        if (periodWritten) setLoaded(true);
        setLoadError(null);

        // On the initial load, give the core content a chance to render before queueing optional reads.
        if (firstUpcomingLoad) {
          await new Promise<void>((resolve) => runWhenIdle(resolve));
          if (fSeq !== fullSeq.current) return false;
        }
        const upcoming = Promise.all([
          Promise.all([listLoans(), getLoanProgress()]).catch(() => null),
          listRecurringRules().catch(() => null),
          listCardCycles().catch(() => null),
          listExpectedRefunds().catch(() => null),
          getStillToPayParts(undefined, hideAmounts).catch(() => null),
          loadActivityPeek(toLocalIsoDate(new Date()), hideAmounts).catch(() => null),
        ]);
        const supplemental = Promise.all([
          getMonthPaceInputs(undefined, hideAmounts).catch(() => null),
          dailyGoal == null
            ? Promise.resolve(null)
            : getDailyGoalStreakSeries(dailyGoal, 1, undefined, hideAmounts)
                .then((series) => series[series.length - 1]?.streakDays ?? 0)
                .catch(() => null),
        ]).then(([paceInputs, streak]) => {
          if (fSeq === fullSeq.current) {
            setExtras((prev) => keepFieldsIfEqual(prev, { hideAmounts, paceInputs, streak }));
          }
        });
        const [loanData, rules, cycles, refundRows, dueParts, peek] = await upcoming;
        if (fSeq !== fullSeq.current) return false;
        const samePrivacy = lastComingUpPrivacy.current === hideAmounts;
        lastComingUpPrivacy.current = hideAmounts;
        if (loanData) {
          const [rows, progress] = loanData;
          // Defaulted loans are still outstanding. Exclude fully closed loans.
          setLoans((prev) =>
            keepIfEqual(
              prev,
              rows.filter((loan) => loan.status !== 'closed')
            )
          );
          setLoanProgress((prev) => keepIfEqual(prev, progress));
        } else if (!samePrivacy) {
          setLoans([]);
          setLoanProgress([]);
        }
        const catById = new Map(cats.map((cat) => [cat.id, cat]));
        const savingsIds = savingsAccountIdsOf(accs);
        // Reapply the current savings filter even when using the last rules after a failed refresh.
        setRecurringRules((prev) => {
          const visibleRules = rules ?? (samePrivacy ? prev : []);
          return keepIfEqual(
            prev,
            hideAmounts
              ? visibleRules.filter((rule) => !isSavingsEntry(rule, catById, savingsIds))
              : visibleRules
          );
        });
        setCardBills((prev) => (cycles === null ? (samePrivacy ? prev : []) : keepIfEqual(prev, cycles)));
        setComingUpError(loanData === null || rules === null || cycles === null);
        setRefunds((prev) =>
          refundRows === null ? (samePrivacy ? prev : []) : keepIfEqual(prev, refundRows)
        );
        setRefundError(refundRows === null);
        setActivity((prev) => (peek === null ? (samePrivacy ? prev : null) : keepIfEqual(prev, peek)));
        // The same parts keep the same map, so a reload that found nothing new draws nothing again.
        setStillToPayParts((prev) =>
          prev && dueParts && JSON.stringify([...prev]) === JSON.stringify([...dueParts]) ? prev : dueParts
        );
        setComingUpPrivacy(hideAmounts);
        // Housekeeping scans do not gate the first useful financial content or the tab transition.
        runWhenIdle(() => {
          if (fSeq !== fullSeq.current) return;
          void loadNeedsYou(
            new Date(),
            loanData && rules
              ? { accounts: accs, rules, loans: loanData[0], currency: defaultCurrency }
              : undefined
          )
            .then((needs) => {
              if (fSeq !== fullSeq.current) return;
              setNeedsYouCount(needs.shown.length);
              setShortfalls((prev) => keepIfEqual(prev, needs.shortfalls ?? []));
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
  // Coming back to Home with nothing changed (no write, same day, same settings) shows what's already here
  // instead of re-running every query.
  const freshness = useFreshness();
  // Reloads Home in place for whatever period is showing now. Every full load is remembered, so one made while Home
  // was open (a pull, a save in a sheet) is not run again the next time it is shown.
  const reload = useCallback(async () => {
    const started = freshness.start([load]);
    const ok = await load(cursorRef.current);
    if (ok) freshness.commit(started);
    return ok;
  }, [load, freshness]);
  useLocalDayRefresh(() => {
    void reload();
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
      if (!freshness.isFresh([load])) void reload();
    }, [load, reload, freshness])
  );
  // A save that doesn't leave Home (the + long-press sheet) — reload in place.
  useEffect(
    () =>
      onTransactionsChanged(() => {
        if (focused.current) void reload();
      }),
    [reload]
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
    loans,
    recurringRules,
    summary,
    carryInMinor,
    olderMoney,
    later,
    loanProgress,
    cardBills,
    currency,
    refunds,
    refundError,
    activity,
    dailySpend,
    todaySpendMinor,
    todayEverydayMinor,
    dailyGoalMinor,
    streakDays: scopedExtras?.streak ?? null,
    paceInputs: scopedExtras?.paceInputs ?? null,
    stillToPayMinor,
    setAside,
    stillToPayParts,
    shortfalls: hideAmounts ? undefined : shortfalls,
    needsYouCount,
    userName,
    loadedCursor,
    loadError,
    loaded: loaded && loadedPrivacy === hideAmounts && periodPrivacy === hideAmounts,
    comingUpError,
    comingUpReady: comingUpPrivacy === hideAmounts,
    hideAmounts,
    reload,
  };
}
