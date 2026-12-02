import { pullRefreshColors } from '@/components/pullRefreshColors';
import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, RefreshControl } from 'react-native';
import Animated, { useSharedValue, useAnimatedScrollHandler } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Appear } from '@/components/Appear';
import { SolidFade } from '@/components/SolidFade';
import { useTabScrollToTop } from '@/hooks/useTabScrollToTop';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import { toLocalIsoDate } from '@/lib/date';
import { monthPace } from '@/lib/pace';
import { CURRENT_PERIOD, PeriodCursor, periodRange, stepPeriod, canStepForward } from '@/lib/period';
import { roundedMinor } from '@/lib/round';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTabScrollPad } from '@/lib/uiScale';
import { HomeHeader } from '@/features/home/HomeHeader';
import { ThisMonthHero } from '@/features/home/ThisMonthHero';
import { ThisMonthHeroSkeleton, AccountLineSkeleton } from '@/features/home/HomeSkeleton';
import { HomeAccounts } from '@/features/home/HomeAccounts';
import { HomeNeedsYou } from '@/features/home/HomeNeedsYou';
import { HomeSheets } from '@/features/home/HomeSheets';
import { createHomeSheets } from '@/features/home/homeSheetsStore';
import { SuuRefreshBadge } from '@/features/home/SuuRefreshBadge';
import { useHomeData } from '@/features/home/useHomeData';
import type { ReadyWrap } from '@/features/wrap/wrapWindow';
import { themedStyles } from '@/theme/themedStyles';

/** Scrolled past this, the month card is under the header: a period change from the header brings it back. */
const CARD_OUT_OF_VIEW = 80;

// Each section of the page compares its props by identity and is drawn again only when one of them changed: the page
// hands them values that keep their identity until what is in them changes (see useHomeData).
const Header = memo(HomeHeader);
const MonthCard = memo(ThisMonthHero);
const Accounts = memo(HomeAccounts);

// Manage accounts: every account, archived ones too, in Profile.
const openAccounts = () => router.push('/profile');

const openSpendingReports = (key: string) => {
  const [kind, offset] = key.split(':');
  const shown: PeriodCursor = { granularity: kind === 'year' ? 'year' : 'month', offset: Number(offset) };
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
  const [refreshing, setRefreshing] = useState(false);
  const [cursor, setCursor] = useState<PeriodCursor>(CURRENT_PERIOD);
  // The period the header shows: the month card turns its page on it, so a new month name never shows the old
  // month's numbers.
  const [displayedPeriodKey, setDisplayedPeriodKey] = useState('month:0');
  const displayedCursor = useMemo<PeriodCursor>(() => {
    const [kind, offset] = displayedPeriodKey.split(':');
    return { granularity: kind === 'year' ? 'year' : 'month', offset: Number(offset) };
  }, [displayedPeriodKey]);
  // Card slide direction on a period change: +1/-1 for a same-granularity step, else 0 (crossfade). State, not a ref
  // (ThisMonthHero reads it in render); set with `setCursor` so one re-render carries both.
  const [heroDirection, setHeroDirection] = useState<-1 | 0 | 1>(0);

  const data = useHomeData(cursor);
  const {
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
    paceInputs,
    stillToPayMinor,
    needsYou,
    readyWraps,
    loadedCursor,
    loadError,
    hideAmounts,
    loaded,
    reload,
  } = data;
  const { homeReady, markHomeReady } = useContext(HomeStartupContext);
  useEffect(() => {
    if (!homeReady && (loaded || loadError)) markHomeReady();
  }, [homeReady, loaded, loadError, markHomeReady]);

  // An account's summary (with the edit form and entries it hands over to) and the add-account form; which sheet is
  // open lives outside React state, so opening or closing one does not redraw the page behind it.
  const [sheets] = useState(createHomeSheets);

  // The header is pinned over the ScrollView; its height pads the content so nothing hides under it. The estimate
  // only covers the first frame before it measures.
  const scrollY = useSharedValue(0);
  // Tapping the logo scrolls Home back to the top.
  const scrollRef = useRef<Animated.ScrollView>(null);
  useTabScrollToTop(scrollRef);
  const reduceMotion = useReduceMotion();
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
  const [measuredHeaderHeight, setHeaderHeight] = useState(0);
  const headerHeight = measuredHeaderHeight || insets.top + 58;

  // Read through a ref so the handlers below keep one identity as the period changes: the sections that take them
  // would otherwise be drawn again for nothing.
  const cursorRef = useRef(cursor);
  useEffect(() => {
    cursorRef.current = cursor;
  });
  const handleCursorChange = useCallback(
    (next: PeriodCursor) => {
      const current = cursorRef.current;
      // Changed from the header while the card is scrolled out of sight: bring it back, or the new period would
      // change nothing that can be seen. Changed on the card itself (a swipe), the page stays where it is.
      if (scrollY.get() > CARD_OUT_OF_VIEW) scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion });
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
    },
    [scrollY, reduceMotion]
  );
  const stepHero = useCallback(
    (dir: -1 | 1) => handleCursorChange(stepPeriod(cursorRef.current, dir)),
    [handleCursorChange]
  );
  const scrollToTop = useCallback(
    () => scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion }),
    [reduceMotion]
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const currencyByAccount = useMemo(
    () => new Map(historyAccounts.map((a) => [a.id, a.currency])),
    [historyAccounts]
  );

  const dispIncome = roundedMinor(summary?.incomeMinor ?? 0);
  // A new expense lights up the balance for a moment (JustAddedGlow): the period's latest expenses in the default
  // currency, leaving out a sensitive one while amounts are hidden.
  const savedExpenseIds = useMemo(
    () =>
      recent
        .filter(
          (entry) =>
            entry.type === 'expense' &&
            !entry.isRefund &&
            currencyByAccount.get(entry.accountId) === currency &&
            (!hideAmounts ||
              (entry.categoryId && categoriesById.get(entry.categoryId)?.isSensitive === false))
        )
        .map((entry) => entry.id),
    [recent, currencyByAccount, currency, hideAmounts, categoriesById]
  );
  const dispExpense = roundedMinor(summary?.expenseMinor ?? 0);
  // Where this month is heading: the current month only, and only once there's enough of it to go on (monthPace
  // returns null before the 5th).
  const todayIso = toLocalIsoDate(new Date());
  const isThisMonth = loadedCursor.granularity === 'month' && loadedCursor.offset === 0;
  const paceMinor =
    paceInputs && summary && isThisMonth
      ? monthPace({ spentMinor: summary.expenseMinor, ...paceInputs, today: todayIso })
      : null;
  const monthEndLabel = (() => {
    const [y, m] = todayIso.split('-').map(Number);
    return new Date(y, m, 0).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  })();
  const savingsInPeriod = roundedMinor(summary?.savingsContributionMinor ?? 0);
  const carryIn = roundedMinor(carryInMinor);
  // What's free to use: what earlier months left over, plus this period's income − expense − what went to savings.
  const surplusInPeriod = carryIn + dispIncome - dispExpense - savingsInPeriod;

  // Handed to the month card as objects, kept the same until what is in them changes, so a redraw of the page that
  // changed none of them does not redraw the card.
  const spendingTrend = useMemo(
    () =>
      loadedCursor.granularity === 'month'
        ? { daily: dailySpend, today: loadedCursor.offset === 0 ? todayIso : periodRange(loadedCursor).end }
        : null,
    [loadedCursor, dailySpend, todayIso]
  );
  const recaps = useMemo(
    () =>
      readyWraps.map((w) => ({
        key: `${w.period}:${w.key}`,
        label: w.label,
        onPress: () => router.push(`/wrap?period=${w.period}`),
      })),
    [readyWraps]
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

  const playWrap = useCallback((w: ReadyWrap) => router.push(`/wrap?period=${w.period}`), []);
  const retryLoad = useCallback(() => void reload(), [reload]);

  return (
    <View style={styles.container}>
      {/* What is free after bills and the month’s line, quick entry, the accounts in one line, and what needs you. */}
      <Animated.ScrollView
        ref={scrollRef}
        style={styles.scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: headerHeight,
          paddingBottom: tabScrollPad + insets.bottom,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            {...pullRefreshColors()}
            // Android draws the spinner at the ScrollView's top edge, which is under the header.
            progressViewOffset={headerHeight}
          />
        }
      >
        {loadError && (
          <Appear style={styles.errorBanner}>
            <Text style={styles.errorTitle}>Couldn&rsquo;t load your data</Text>
            <Text style={styles.errorDetail}>{loadError}</Text>
            {/* Pulling down also retries, but nothing says so: offer it where the problem is said. */}
            <PrimaryButton
              title="Try again"
              compact
              variant="secondary"
              onPress={retryLoad}
              style={styles.errorRetry}
            />
          </Appear>
        )}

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
                onSeeInsights={openSpendingReports}
                incomeMinor={dispIncome}
                spentMinor={dispExpense}
                savingsMinor={savingsInPeriod}
                surplusMinor={surplusInPeriod}
                carryMinor={carryIn}
                dueMinor={isThisMonth ? roundedMinor(stillToPayMinor) : null}
                recaps={recaps}
                // Today is always about today: only alongside the current period.
                today={todayGoal}
                todaySpentMinor={isThisMonth ? todayEverydayMinor : null}
                pace={pace}
                savedExpenseIds={isThisMonth ? savedExpenseIds : undefined}
              />
            </SolidFade>
          ) : (
            <ThisMonthHeroSkeleton />
          )}
        </View>

        {!loaded && <AccountLineSkeleton />}

        {/* After a failed first load nothing is known yet, so the "fresh start" card would tell someone with
            accounts that they have none. */}
        {loaded && !(loadError && historyAccounts.length === 0) && (
          <SolidFade>
            <Accounts
              accounts={accounts}
              currency={currency}
              onOpenAccounts={openAccounts}
              onOpenAccount={sheets.openAccount}
              onAddAccount={sheets.openAddAccount}
            />
          </SolidFade>
        )}

        {/* Upcoming payments, budgets, goals and refunds live in Plan; entries in Activity; Home keeps what needs
            acting on now. */}
        {loaded && historyAccounts.length > 0 && <HomeNeedsYou items={needsYou} />}
      </Animated.ScrollView>

      <Header
        cursor={displayedCursor}
        onChange={handleCursorChange}
        alertCount={needsYou.length}
        // A ready recap shows in the header, and also under "How it adds up".
        wraps={readyWraps}
        onPlayWrap={playWrap}
        scrollY={scrollY}
        onHeight={setHeaderHeight}
        onBrandPress={scrollToTop}
      />
      <SuuRefreshBadge refreshing={refreshing} />

      <HomeSheets
        sheets={sheets}
        cursor={cursor}
        accounts={accounts}
        historyAccounts={historyAccounts}
        categories={categories}
        reload={reload}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.home.background },
    scroll: { flex: 1 },
    heroGap: { marginTop: theme.layout.screenTopGap },
    errorBanner: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 16,
      padding: 16,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.expenseTint,
      borderWidth: theme.border.thin,
      borderColor: theme.colors.expense,
    },
    errorTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.expenseText },
    errorDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 4,
      lineHeight: 16,
    },
    errorRetry: { marginTop: 8, alignSelf: 'flex-start' },
  })
);
