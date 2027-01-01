import { usePullRefresh } from '@/hooks/usePullRefresh';
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, RefreshControl } from 'react-native';
import Animated, { useSharedValue, useAnimatedScrollHandler } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { SolidFade } from '@/components/SolidFade';
import { useTabScrollToTop } from '@/hooks/useTabScrollToTop';
import { useStacked } from '@/hooks/useStacked';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { HOME_CARD } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { categorySentence } from '@/lib/categoryLabel';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonth } from '@/lib/dateLabels';
import { investmentIdsOf } from '@/lib/investment';
import { monthPace } from '@/lib/pace';
import { CURRENT_PERIOD, PeriodCursor, periodRange, stepPeriod, canStepForward } from '@/lib/period';
import { recurringRulesInCurrency } from '@/lib/recurringScope';
import { roundedMinor } from '@/lib/round';
import { useStableSet, useStableValue } from '@/lib/stableData';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTabScrollPad } from '@/lib/uiScale';
import { HomeHeader } from './HomeHeader';
import { ThisMonthHero } from './ThisMonthHero';
import { takeSetAside } from './heroSlices';
import { DailyGoalSheet } from './DailyGoalSheet';
import { ThisMonthHeroSkeleton, HomeRowsSkeleton, HomeSectionSkeleton } from './HomeSkeleton';
import { MonthPill } from './MonthPill';
import { HomeAccounts } from './HomeAccounts';
import { HomeComingUp } from './HomeComingUp';
import { HomeSheets } from './HomeSheets';
import { createHomeSheets } from './homeSheetsStore';
import { SuuRefreshBadge } from './SuuRefreshBadge';
import { QuickIcons } from './QuickIcons';
import { billDaysIn, buildUpcomingItems } from './upcomingItems';
import { useHomeData } from './useHomeData';
import { useOpenRefund } from './useOpenRefund';
import { buildLoansSummary } from '@/features/plan/planOverview';
import { themedStyles } from '@/theme/themedStyles';

/** Scrolled past this, the month card's own period pill is under the header: the change came from the header's chip. */
const CARD_OUT_OF_VIEW = 80;

// Each section of the page compares its props by identity and is drawn again only when one of them changed: the page
// hands them values that keep their identity until what is in them changes (see useHomeData).
const Header = memo(HomeHeader);
const MonthCard = memo(ThisMonthHero);
const Accounts = memo(HomeAccounts);
const ComingUp = memo(HomeComingUp);

const openAccounts = () => pushOnce('/profile');

const openComingUp = () => router.navigate({ pathname: '/recurring', params: { tab: 'upcoming' } });

/** The period behind a month card's key ("month:-1"). */
const cursorOf = (key: string): PeriodCursor => {
  const [kind, offset] = key.split(':');
  return { granularity: kind === 'year' ? 'year' : 'month', offset: Number(offset) };
};

const openSpendingReports = (key: string) => {
  const shown = cursorOf(key);
  const range = periodRange(shown);
  router.navigate({
    pathname: '/reports',
    params:
      shown.granularity === 'month' ? { month: String(shown.offset) } : { from: range.start, to: range.end },
  });
};

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const tabScrollPad = useTabScrollPad();
  const [cursor, setCursor] = useState<PeriodCursor>(CURRENT_PERIOD);
  // The period the header's chip shows: the month card turns its page on it, so a new month name never shows the old
  // month's numbers.
  const [displayedPeriodKey, setDisplayedPeriodKey] = useState('month:0');
  const displayedCursor = useMemo(() => cursorOf(displayedPeriodKey), [displayedPeriodKey]);
  // Hero slide direction on month change: +1/-1 for a same-granularity step, else 0 (crossfade). State, not
  // a ref (ThisMonthHero reads it in render); set with `setCursor` so one re-render carries both.
  const [heroDirection, setHeroDirection] = useState<-1 | 0 | 1>(0);

  const data = useHomeData(cursor);
  const {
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
    dailySpend,
    todaySpendMinor,
    todayEverydayMinor,
    dailyGoalMinor,
    streakDays,
    paceInputs,
    stillToPayMinor,
    setAside,
    stillToPayParts,
    shortfalls,
    needsYouCount,
    userName,
    loadedCursor,
    loadError,
    comingUpError,
    comingUpReady,
    hideAmounts,
    loaded,
    reload,
  } = data;
  const { homeReady, markHomeReady } = useContext(HomeStartupContext);
  useEffect(() => {
    if (!homeReady && (loaded || loadError)) markHomeReady();
  }, [homeReady, loaded, loadError, markHomeReady]);

  // The sheets (an account's summary and edit form, an entry's detail, the new-account form): which is open is kept
  // outside React state, so opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createHomeSheets);
  const openRefund = useOpenRefund(sheets);
  const { open: openRefundPurchase } = openRefund;

  // The header overlays the ScrollView and collapses on scroll (see HomeHeader); its expanded height pads
  // the content so nothing hides under it. The estimate only covers the first frame before it measures.
  const scrollY = useSharedValue(0);
  // Tapping the logo scrolls Home back to the top.
  const scrollRef = useRef<Animated.ScrollView>(null);
  useTabScrollToTop(scrollRef);
  const reduceMotion = useReduceMotion();
  // Also re-read the offset where the list stops: a throttled last scroll event can miss it, which would leave the
  // header a little collapsed with the list at its top (see useCollapsingHeader).
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
    onEndDrag: (e) => {
      scrollY.value = e.contentOffset.y;
    },
    onMomentumEnd: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });
  const stackedHeader = useStacked();
  const [measuredHeaderHeight, setHeaderHeight] = useState(0);
  const headerHeight = measuredHeaderHeight || insets.top + (stackedHeader ? 82 : 66);

  // Read through a ref so the handlers below keep one identity as the period changes: the sections that take them
  // would otherwise be drawn again for nothing.
  const cursorRef = useRef(cursor);
  useLayoutEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);
  const handleCursorChange = useCallback((next: PeriodCursor) => {
    const current = cursorRef.current;
    setHeroDirection(
      next.granularity !== current.granularity
        ? 0
        : next.offset > current.offset
          ? 1
          : next.offset < current.offset
            ? -1
            : 0
    );
    setCursor(next);
  }, []);
  // Only the pinned month picker brings the overview back into view. Swiping a
  // partially visible dial must never start a second, vertical animation.
  const changeFromHeader = useCallback(
    (next: PeriodCursor) => {
      if (scrollY.get() > CARD_OUT_OF_VIEW) scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion });
      handleCursorChange(next);
    },
    [handleCursorChange, scrollY, reduceMotion]
  );
  const stepHero = useCallback(
    (dir: -1 | 1) => handleCursorChange(stepPeriod(cursorRef.current, dir)),
    [handleCursorChange]
  );
  const scrollToTop = useCallback(
    () => scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion }),
    [reduceMotion]
  );
  const renderPeriod = useCallback(
    (key: string, line: string) => (
      <MonthPill cursor={cursorOf(key)} onChange={handleCursorChange} line={line} />
    ),
    [handleCursorChange]
  );

  const pull = usePullRefresh(reload, headerHeight);
  // While a finger reads days off the month dial, neither scrolling nor pull-to-refresh may take it away.
  const [dialHeld, setDialHeld] = useState(false);

  // What the sections below say of accounts, categories and savings: only names, currencies and which are savings or
  // investments. Balances move with every entry, and must not redraw sections that do not show them.
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accountLabels = useStableValue(
    historyAccounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))
  );
  const accountsById = useMemo(() => new Map(accountLabels.map((a) => [a.id, a])), [accountLabels]);
  const investIds = useStableSet(useMemo(() => investmentIdsOf(historyAccounts), [historyAccounts]));

  const dispIncome = roundedMinor(summary?.incomeMinor ?? 0);
  const savedExpenseIds = useMemo(
    () =>
      recent
        .filter(
          (entry) =>
            entry.type === 'expense' &&
            !entry.isRefund &&
            accountsById.get(entry.accountId)?.currency === currency &&
            (!hideAmounts ||
              (entry.categoryId && categoriesById.get(entry.categoryId)?.isSensitive === false))
        )
        .map((entry) => entry.id),
    [recent, accountsById, currency, hideAmounts, categoriesById]
  );
  const dispExpense = roundedMinor(summary?.expenseMinor ?? 0);
  // Refunds bigger than the period's spending: the spending reads zero, and the rest is money back to spend.
  const refundOver = roundedMinor(summary?.excessRefundMinor ?? 0);
  // Where this month is heading — the current month only, and only once
  // there's enough of it to go on (monthPace returns null before the 5th).
  const todayIso = toLocalIsoDate(new Date());
  const isThisMonth = loadedCursor.granularity === 'month' && loadedCursor.offset === 0;
  const paceMinor =
    paceInputs && summary && isThisMonth
      ? monthPace({
          spentMinor: summary.expenseMinor,
          ...paceInputs,
          // Entered for later this month: still to come, like a bill.
          dueRestOfMonthMinor: paceInputs.dueRestOfMonthMinor + later.spentMinor,
          today: todayIso,
        })
      : null;
  const monthEndLabel = (() => {
    const [y, m] = todayIso.split('-').map(Number);
    return dayMonth(toLocalIsoDate(new Date(y, m, 0)));
  })();
  const savingsInPeriod = roundedMinor(summary?.savingsContributionMinor ?? 0);
  // Income − expense − whatever was already moved into savings this period.
  const carryIn = roundedMinor(carryInMinor);
  // What's free to use: what earlier months left over, plus this period's own surplus.
  // Savings beyond that came from money you had before Yume, so they take nothing from the period.
  const olderUsed = roundedMinor(olderMoney.usedMinor);
  // This month, what goals keep in these accounts and the SIPs still to come are not free either.
  const goalsKept = isThisMonth ? roundedMinor(setAside.goalsMinor) : 0;
  const comingSavings = isThisMonth ? roundedMinor(setAside.comingMinor + later.savedMinor) : 0;
  // Bills and EMIs, and spending already entered for later this month.
  const stillToCome = roundedMinor(stillToPayMinor) + (isThisMonth ? roundedMinor(later.spentMinor) : 0);
  const afterSetAside = takeSetAside(
    carryIn + dispIncome - dispExpense + refundOver - savingsInPeriod + olderUsed,
    goalsKept + comingSavings,
    roundedMinor(olderMoney.leftMinor),
    isThisMonth
      ? {
          dueMinor: stillToCome,
          savedMinor: savingsInPeriod,
          olderUsedMinor: olderUsed,
        }
      : undefined
  );
  const surplusInPeriod = afterSetAside.surplusMinor;

  // Handed to the month card as objects, kept the same until what is in them changes, so a redraw of the page that
  // changed none of them does not redraw the card.
  const spendingTrend = useMemo(
    () =>
      loadedCursor.granularity === 'month'
        ? {
            daily: dailySpend,
            today: loadedCursor.offset === 0 ? todayIso : periodRange(loadedCursor).end,
            mode: (loadedCursor.offset === 0 ? 'week' : 'month') as 'week' | 'month',
          }
        : null,
    [loadedCursor, dailySpend, todayIso]
  );
  const todayGoal = useMemo(
    () =>
      dailyGoalMinor != null && loadedCursor.offset === 0
        ? { spentMinor: todaySpendMinor, goalMinor: dailyGoalMinor }
        : null,
    [dailyGoalMinor, loadedCursor.offset, todaySpendMinor]
  );
  const pace = useMemo(
    () => (paceMinor != null ? { projectedMinor: paceMinor, byLabel: monthEndLabel } : null),
    [paceMinor, monthEndLabel]
  );

  // Rebuilt only when its inputs change, not on every swipe or scroll-driven render.
  const upcoming = useMemo(() => {
    const cat = (id: string | null) => (id ? categoriesById.get(id) : undefined);
    return buildUpcomingItems({
      investmentIds: investIds,
      loans: buildLoansSummary(loans, loanProgress).rows.flatMap((row) =>
        row.direction === 'borrowed' && row.nextDueDate && row.nextEmiMinor != null
          ? [{ id: row.id, name: row.name, nextDueDate: row.nextDueDate, nextEmiMinor: row.nextEmiMinor }]
          : []
      ),
      cardBills,
      rules: recurringRulesInCurrency(recurringRules, accountLabels, currency),
      accountName: (id) => (id ? accountsById.get(id)?.name : undefined),
      categoryName: (id) => {
        const c = cat(id);
        const parentId = c?.parentId;
        return c && categorySentence(c.name, parentId ? cat(parentId)?.name : undefined);
      },
      categoryIcon: (id) => {
        const c = cat(id);
        return c && { name: c.icon, color: c.color };
      },
    });
  }, [
    loans,
    loanProgress,
    cardBills,
    recurringRules,
    categoriesById,
    accountsById,
    accountLabels,
    investIds,
    currency,
  ]);

  // The days a bill falls due, marked around the month dial.
  const billDays = useMemo(
    () => (isThisMonth ? billDaysIn(upcoming, todayIso.slice(0, 7)) : []),
    [upcoming, isThisMonth, todayIso]
  );

  // The daily goal is set from Home: the sheet remembers what the month allows a day, for its one line about it.
  const [goalSheet, setGoalSheet] = useState<{ paceMinor: number | null } | null>(null);
  const openGoalSheet = useCallback((paceMinor: number | null) => setGoalSheet({ paceMinor }), []);
  const closeGoalSheet = useCallback(() => setGoalSheet(null), []);
  const openGarden = useCallback(() => pushOnce('/garden'), []);
  const retryLoad = useCallback(() => void reload(), [reload]);
  const openRefundById = useCallback((id: string) => void openRefundPurchase(id), [openRefundPurchase]);

  return (
    <View style={styles.container}>
      <Header
        cursor={displayedCursor}
        onChange={changeFromHeader}
        userName={userName}
        alertCount={needsYouCount}
        scrollY={scrollY}
        listInset={headerHeight}
        onHeight={setHeaderHeight}
        onBrandPress={scrollToTop}
      />
      {/* The month card, the shortcuts, what is coming up and the accounts. */}
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: tabScrollPad + insets.bottom,
        }}
        scrollEnabled={!dialHeld}
        refreshControl={<RefreshControl {...pull} enabled={!dialHeld} />}
      >
        {loadError && <ScreenLoadError title="your data" message={loadError} onRetry={retryLoad} embedded />}

        <View style={styles.heroGap}>
          {loaded && historyAccounts.length === 0 ? null : loaded ? (
            <SolidFade>
              <MonthCard
                periodKey={`${loadedCursor.granularity}:${loadedCursor.offset}`}
                direction={heroDirection}
                renderPeriod={renderPeriod}
                onPeriodDisplayed={setDisplayedPeriodKey}
                canStepForward={canStepForward(cursor)}
                onStep={stepHero}
                spendingTrend={spendingTrend}
                onSeeInsights={openSpendingReports}
                incomeMinor={dispIncome}
                spentMinor={dispExpense}
                refundOverMinor={refundOver}
                savingsMinor={savingsInPeriod}
                surplusMinor={surplusInPeriod}
                carryMinor={carryIn}
                olderMinor={olderUsed + afterSetAside.olderMinor}
                goalsMinor={goalsKept}
                comingMinor={comingSavings}
                dueMinor={isThisMonth ? stillToCome : null}
                laterInMinor={isThisMonth ? roundedMinor(later.incomeMinor) : 0}
                // Today is always about today — only alongside the current period.
                today={todayGoal}
                todaySpentMinor={isThisMonth ? todayEverydayMinor : null}
                pace={pace}
                billDays={billDays}
                streakDays={streakDays}
                onEditGoal={openGoalSheet}
                onOpenGarden={openGarden}
                onDialHold={setDialHeld}
                savedExpenseIds={isThisMonth ? savedExpenseIds : undefined}
              />
            </SolidFade>
          ) : (
            <ThisMonthHeroSkeleton />
          )}
        </View>

        {loaded && historyAccounts.length > 0 && (
          <View style={styles.shortcuts}>
            <QuickIcons billsDue={upcoming.items.filter((item) => item.payable || item.urgent).length} />
          </View>
        )}

        {!loaded && (
          <>
            <View style={styles.shortcuts}>
              <QuickIcons loading />
            </View>
            <View style={styles.group}>
              <HomeSectionSkeleton title="Upcoming" lineWidth={170}>
                <HomeRowsSkeleton rows={1} />
              </HomeSectionSkeleton>
            </View>
            <View style={styles.group}>
              <HomeSectionSkeleton title="Your accounts" lineWidth={190}>
                <HomeRowsSkeleton />
              </HomeSectionSkeleton>
            </View>
          </>
        )}

        {/* Next payments and pending refunds stay visible without tabs. */}
        {loaded && historyAccounts.length > 0 && !comingUpReady && (
          <View style={styles.group}>
            <HomeSectionSkeleton title="Upcoming" lineWidth={170}>
              <HomeRowsSkeleton rows={1} />
            </HomeSectionSkeleton>
          </View>
        )}
        {loaded && historyAccounts.length > 0 && comingUpReady && (
          <SolidFade style={styles.group}>
            <ComingUp
              upcoming={upcoming}
              today={todayIso}
              refunds={refunds}
              refundError={refundError}
              openingRefund={openRefund.opening}
              onOpenRefund={openRefundById}
              onRetryRefunds={retryLoad}
              onSeeAll={openComingUp}
              stillToPayMinor={roundedMinor(stillToPayMinor)}
              stillToPayParts={stillToPayParts}
              loadFailed={comingUpError}
              onRetry={retryLoad}
            />
          </SolidFade>
        )}
        {/* After a failed first load nothing is known yet, so
            the "fresh start" card would tell someone with accounts that they have none. */}
        {loaded && !(loadError && historyAccounts.length === 0) && (
          <SolidFade style={styles.group}>
            <Accounts
              accounts={accounts}
              currency={currency}
              onOpenAccounts={openAccounts}
              onOpenAccount={sheets.openAccount}
              onAddAccount={sheets.openAddAccount}
            />
          </SolidFade>
        )}
      </Animated.ScrollView>

      <SuuRefreshBadge refreshing={pull.refreshing} />

      <HomeSheets
        shortfalls={shortfalls}
        sheets={sheets}
        cursor={cursor}
        accounts={accounts}
        historyAccounts={historyAccounts}
        categories={categories}
        reload={reload}
      />
      <DailyGoalSheet
        visible={goalSheet != null}
        goalMinor={dailyGoalMinor}
        currency={currency}
        paceMinor={goalSheet?.paceMinor ?? null}
        onClose={closeGoalSheet}
        onSaved={() => void reload()}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.home.background },
    scroll: { flex: 1 },
    heroGap: { marginTop: theme.layout.screenTopGap },
    // One gap between the boxes down the page.
    group: { marginTop: HOME_CARD.gap },
    shortcuts: { marginTop: HOME_CARD.gap },
  })
);
