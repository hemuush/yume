import { usePullRefresh } from '@/hooks/usePullRefresh';
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, RefreshControl, type ScrollViewInstance } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { SolidFade } from '@/components/SolidFade';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { theme } from '@/constants/theme';
import { categorySentence } from '@/lib/categoryLabel';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonth } from '@/lib/dateLabels';
import { investmentIdsOf } from '@/lib/investment';
import { monthPace } from '@/lib/pace';
import {
  CURRENT_PERIOD,
  PeriodCursor,
  periodRange,
  periodShortLabel,
  stepPeriod,
  canStepForward,
} from '@/lib/period';
import { recurringRulesInCurrency } from '@/lib/recurringScope';
import { roundedMinor } from '@/lib/round';
import { useStableSet, useStableValue } from '@/lib/stableData';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { HEADER } from '@/components/headerMetrics';
import { formatMoneyDisplay } from '@/lib/money';
import { openAddOfType } from '@/lib/openAdd';
import { HomeHeader } from './HomeHeader';
import { HomeSky } from './HomeSky';
import { heroHeadline } from './heroMoney';
import { ThisMonthHero } from './ThisMonthHero';
import { takeSetAside } from './heroSlices';
import { DailyGoalSheet } from './DailyGoalSheet';
import {
  AccountsSkeleton,
  ActivitySkeleton,
  HomeSectionSkeleton,
  ThisMonthHeroSkeleton,
  UpcomingSkeleton,
} from './HomeSkeleton';
import { HomeAccounts } from './HomeAccounts';
import { HomeComingUp } from './HomeComingUp';
import { HomeSheets } from './HomeSheets';
import { createHomeSheets } from './homeSheetsStore';
import { SuuRefreshBadge } from './SuuRefreshBadge';
import { QuickIcons } from './QuickIcons';
import { HomeActivity } from './HomeActivity';
import { HomeToday } from './HomeToday';
import { Section } from '@/components/Section';
import { billDaysIn, buildUpcomingItems } from './upcomingItems';
import { useHomeData } from './useHomeData';
import { useOpenRefund } from './useOpenRefund';
import { buildLoansSummary } from '@/features/plan/planOverview';
import { themedStyles } from '@/theme/themedStyles';

/** Scrolled past this, the month's figures are out of sight: a change from the header's pill brings them back. */
const CARD_OUT_OF_VIEW = 80;
/** Where the header folds before the large figure has been measured. */
const FOLD_GUESS = 150;
/** How far through the fold the header's small figure and + take over the touches. */
const FOLDED_AT = 0.55;
/** How far below the header the sky reaches. */
const SKY_BELOW_HEADER = 290;

const addExpense = () => void openAddOfType('expense');

// Each section of the page compares its props by identity and is drawn again only when one of them changed: the page
// hands them values that keep their identity until what is in them changes (see useHomeData).
const Header = memo(HomeHeader);
const MonthCard = memo(ThisMonthHero);
const Accounts = memo(HomeAccounts);
const ComingUp = memo(HomeComingUp);
const Activity = memo(HomeActivity);
const Today = memo(HomeToday);

const openAccounts = () => pushOnce('/profile');

const openComingUp = () => router.navigate({ pathname: '/recurring', params: { tab: 'upcoming' } });

const openActivity = () => router.navigate({ pathname: '/transactions', params: { view: 'week' } });

/** The period behind a month card's key ("month:-1"). */
const cursorOf = (key: string): PeriodCursor => {
  const [kind, offset] = key.split(':');
  return { granularity: kind === 'year' ? 'year' : 'month', offset: Number(offset) };
};

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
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
    activity,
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

  // Tapping the logo scrolls Home back to the top.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useSharedValue(0);
  const reduceMotion = useReduceMotion();
  // The header is drawn over the page: the page leaves its height free, and folds it once the large figure has gone
  // under it.
  const [headerHeight, setHeaderHeight] = useState(
    insets.top + HEADER.topGap + HEADER.actionSize + HEADER.bottomGap
  );
  const [figureBottom, setFigureBottom] = useState<number | null>(null);
  const measureFigure = useCallback((bottom: number) => setFigureBottom(Math.round(bottom)), []);
  const fold = figureBottom == null ? FOLD_GUESS : theme.layout.screenTopGap + figureBottom;
  const [folded, setFolded] = useState(false);
  const foldedNow = useSharedValue(false);
  const track = (y: number) => {
    'worklet';
    scrollY.value = y;
    const next = y >= fold * FOLDED_AT;
    if (next !== foldedNow.value) {
      foldedNow.value = next;
      runOnJS(setFolded)(next);
    }
  };
  // The last throttled event can be a few points short of where the page stopped, so the end of a drag and of a
  // glide are read too.
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => track(e.contentOffset.y),
    onEndDrag: (e) => track(e.contentOffset.y),
    onMomentumEnd: (e) => track(e.contentOffset.y),
  });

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
  // Only the header's month picker brings the overview back into view. Swiping
  // partially visible figures must never start a second, vertical animation.
  const changeFromHeader = useCallback(
    (next: PeriodCursor) => {
      if (scrollY.value > CARD_OUT_OF_VIEW) scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion });
      handleCursorChange(next);
    },
    [handleCursorChange, reduceMotion, scrollY]
  );
  const stepHero = useCallback(
    (dir: -1 | 1) => handleCursorChange(stepPeriod(cursorRef.current, dir)),
    [handleCursorChange]
  );
  const scrollToTop = useCallback(
    () => scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion }),
    [reduceMotion]
  );
  const pull = usePullRefresh(reload, headerHeight);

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
  const pace = useMemo(
    () => (paceMinor != null ? { projectedMinor: paceMinor, byLabel: monthEndLabel } : null),
    [paceMinor, monthEndLabel]
  );

  // The same figures the top of Home leads with, for today's share of them.
  const todayMoney = useStableValue({
    incomeMinor: dispIncome,
    spentMinor: dispExpense,
    savingsMinor: savingsInPeriod,
    surplusMinor: surplusInPeriod,
    carryMinor: carryIn,
    goalsMinor: goalsKept,
    comingMinor: comingSavings,
    dueMinor: isThisMonth ? stillToCome : null,
  });

  // What the folded header keeps of the large figure, once there is one.
  const canFold = loaded && historyAccounts.length > 0;
  const headline = heroHeadline(todayMoney, hideAmounts, isThisMonth || loadedCursor.offset === 0);
  const foldedLabel =
    loadedCursor.offset === 0
      ? headline.figureLabel
      : `${headline.figureLabel} · ${periodShortLabel(loadedCursor)}`;
  const foldedAmount = headline.minor == null ? null : formatMoneyDisplay(headline.minor);
  const foldedHeadline = useMemo(
    () => (canFold && foldedAmount != null ? { label: foldedLabel, amount: foldedAmount } : null),
    [canFold, foldedLabel, foldedAmount]
  );
  const folds = foldedHeadline != null;
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: folds ? Math.max(0, 1 - scrollY.value / (fold * 0.75)) : 1,
  }));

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
      categoryIcon: (id) => cat(id)?.icon,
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
      {/* First, so a screen reader meets it first; its own style draws it over the page. */}
      <Header
        cursor={displayedCursor}
        onChange={changeFromHeader}
        userName={userName}
        alertCount={needsYouCount}
        onBrandPress={scrollToTop}
        scrollY={scrollY}
        fold={fold}
        folded={folded}
        headline={foldedHeadline}
        onAdd={addExpense}
        onHeight={setHeaderHeight}
      />
      {/* The one screen: this month, the accounts, the week, what is scheduled, the other screens and today. */}
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.scroll}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        // Let go part way through the fold and it settles, open or folded; past it the page scrolls freely.
        snapToOffsets={folds ? [fold] : undefined}
        snapToEnd={false}
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: theme.layout.screenScrollPad + insets.bottom,
        }}
        refreshControl={<RefreshControl {...pull} />}
      >
        <HomeSky height={headerHeight + SKY_BELOW_HEADER} />
        {loadError && <ScreenLoadError title="your data" message={loadError} onRetry={retryLoad} embedded />}

        <View style={styles.heroGap}>
          {loaded && historyAccounts.length === 0 ? null : loaded ? (
            <SolidFade>
              <MonthCard
                periodKey={`${loadedCursor.granularity}:${loadedCursor.offset}`}
                direction={heroDirection}
                onPeriodDisplayed={setDisplayedPeriodKey}
                canStepForward={canStepForward(cursor)}
                onStep={stepHero}
                spendingTrend={spendingTrend}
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
                pace={pace}
                billDays={billDays}
                savedExpenseIds={isThisMonth ? savedExpenseIds : undefined}
                fadeStyle={fadeStyle}
                onFigureBottom={measureFigure}
              />
            </SolidFade>
          ) : (
            <ThisMonthHeroSkeleton />
          )}
        </View>

        {!loaded && (
          <>
            <View style={styles.group}>
              <HomeSectionSkeleton title="Your accounts" lineWidth={190}>
                <AccountsSkeleton />
              </HomeSectionSkeleton>
            </View>
            <View style={styles.group}>
              <HomeSectionSkeleton title="Activity" lineWidth={150}>
                <ActivitySkeleton />
              </HomeSectionSkeleton>
            </View>
            <View style={styles.group}>
              <HomeSectionSkeleton title="Scheduled" lineWidth={170}>
                <UpcomingSkeleton />
              </HomeSectionSkeleton>
            </View>
            <Section compact title="More">
              <QuickIcons loading />
            </Section>
          </>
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
        {loaded && historyAccounts.length > 0 && activity && (
          <SolidFade>
            <Activity
              peek={activity}
              categoriesById={categoriesById}
              accountsById={accountsById}
              investmentIds={investIds}
              onSeeAll={openActivity}
              onOpenEntry={sheets.openEntry}
            />
          </SolidFade>
        )}
        {/* Its read comes with Scheduled’s, so it holds its place until then. */}
        {loaded && historyAccounts.length > 0 && !activity && !comingUpReady && (
          <View style={styles.group}>
            <HomeSectionSkeleton title="Activity" lineWidth={150}>
              <ActivitySkeleton />
            </HomeSectionSkeleton>
          </View>
        )}
        {/* The next payment and pending refunds. */}
        {loaded && historyAccounts.length > 0 && !comingUpReady && (
          <View style={styles.group}>
            <HomeSectionSkeleton title="Scheduled" lineWidth={170}>
              <UpcomingSkeleton />
            </HomeSectionSkeleton>
          </View>
        )}
        {loaded && historyAccounts.length > 0 && comingUpReady && (
          <SolidFade>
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
        {/* The other screens, reached from nowhere else, so shown before the first account too. */}
        {loaded && !(loadError && historyAccounts.length === 0) && (
          <Section compact title="More">
            <QuickIcons />
          </Section>
        )}
        {/* Today is always about today: only alongside the current month. */}
        {loaded && historyAccounts.length > 0 && isThisMonth && (
          <Today
            money={todayMoney}
            todaySpentMinor={todaySpendMinor}
            everydaySpentMinor={todayEverydayMinor}
            goalMinor={dailyGoalMinor}
            streakDays={streakDays}
            onEditGoal={openGoalSheet}
            onOpenGarden={openGarden}
          />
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
    // Added to a section's own 12 where a skeleton or the accounts stand apart from what is above.
    group: { marginTop: 4 },
  })
);
