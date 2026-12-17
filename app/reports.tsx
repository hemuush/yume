import { pullRefreshColors } from '@/components/pullRefreshColors';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView, ScrollViewInstance, RefreshControl } from 'react-native';
import { SolidFade } from '@/components/SolidFade';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { isIsoDate, toLocalIsoDate } from '@/lib/date';
import { CURRENT_PERIOD, isCustomWindow, windowRange, type ReportWindow } from '@/lib/period';
import { theme } from '@/constants/theme';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { BreakdownTab } from '@/features/reports/BreakdownTab';
import { OverviewTab } from '@/features/reports/OverviewTab';
import { periodModel } from '@/features/reports/periodModel';
import { PeriodStepper } from '@/features/reports/PeriodRow';
import { ReportsHeader } from '@/features/reports/ReportsHeader';
import { ReportsSkeleton } from '@/features/reports/ReportsSkeleton';
import { TrendsTab } from '@/features/reports/TrendsTab';
import { useDayEntries } from '@/features/reports/useDayEntries';
import { useReportDetails, type CategoryGroup } from '@/features/reports/useReportDetails';
import { useReportsData } from '@/features/reports/useReportsData';
import type { StoryAction } from '@/features/reports/reportsInsights';
import { styles } from '@/features/reports/reports.styles';
import type { CategoryBreakdownItem } from '@/db/reports';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** Rows shown before "N more" in Categories (CategoryList's own limit). */
const CATEGORIES_COLLAPSED = 5;

const Header = memo(ReportsHeader);

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [cursor, setCursor] = useState<ReportWindow>(CURRENT_PERIOD);
  // "Where it went" (spending) or "Where it came from" (income).
  const [flow, setFlow] = useState<'expense' | 'income'>('expense');
  // `?month=-1` opens a month (0 = this, -1 = last); `?from=&to=` (YYYY-MM-DD) opens that range. The tab
  // may already be mounted, so react to each new link, then clear the param.
  const {
    month: monthParam,
    from: fromParam,
    to: toParam,
  } = useLocalSearchParams<{
    month?: string;
    from?: string;
    to?: string;
  }>();
  useEffect(() => {
    if (monthParam == null) return;
    const offset = Number(monthParam);
    if (Number.isInteger(offset) && offset <= 0 && offset >= -120) {
      setCursor({ granularity: 'month', offset });
    }
    router.setParams({ month: undefined });
  }, [monthParam]);
  useEffect(() => {
    if (fromParam == null && toParam == null) return;
    if (isIsoDate(fromParam) && isIsoDate(toParam) && fromParam <= toParam) {
      setCursor({ granularity: 'custom', start: fromParam, end: toParam });
    }
    router.setParams({ from: undefined, to: undefined });
  }, [fromParam, toParam]);

  // The heatmap day open under the grid, and whether its sheet is open.
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // A category the heatmap is narrowed to.
  // The category row opened in Categories, with its subcategory split.
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  // Categories grouped by category (the default) or by account, with the account row opened.
  const [labelsOpen, setLabelsOpen] = useState(false);
  useEffect(() => setLabelsOpen(false), [cursor, flow]);
  const [group, setGroup] = useState<CategoryGroup>('category');
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null);
  // "Where it went" shows the top 5 categories by default like every long list; reset on period change so a
  // stale month's expanded list never carries over.
  const [catExpanded, setCatExpanded] = useState(false);
  // Stable header and tabs are normal-flow siblings, so neither can cover content.
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Where the Breakdown and Days sections start, so a link that targets one scrolls to it (the page is one column).
  const sectionY = useRef({ base: 0, cats: 0, days: 0 });
  const scrollToSection = useCallback(
    (name: 'cats' | 'days') =>
      scrollRef.current?.scrollTo({
        y: Math.max(0, sectionY.current.base + sectionY.current[name] - 8),
        animated: !reduceMotion,
      }),
    [reduceMotion]
  );

  const onLoadStart = useCallback(() => setCatExpanded(false), []);
  const data = useReportsData(cursor, { onLoadStart });
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await data.reload();
    } finally {
      setRefreshing(false);
    }
  };
  const {
    hideAmounts,
    comparison,
    categories,
    savingsIds,
    daily,
    budget,
    startingBalanceNames,
    trend,
    netWorthTrend,
    cashFlow,
    catTracks,
    ready,
    sectionReady,
    trendsReady,
    trendsError,
    retryTrends,
    sectionError,
    retrySection,
    status,
    errorText,
    version,
    load,
  } = data;
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const range = useMemo(() => windowRange(cursor), [cursor]);
  const today = toLocalIsoDate(new Date());
  // A new period starts clean: no day open, no filter, no category picked.
  const cursorKey = isCustomWindow(cursor)
    ? `${cursor.start}|${cursor.end}`
    : `${cursor.granularity}:${cursor.offset}`;
  // The day under the heatmap's inspector: the one touched last, else today (or the period's last day).
  const inspectIso = selectedDay ?? (range.end < today ? range.end : today);
  const dayEntries = useDayEntries({
    iso: inspectIso,
    hideAmounts,
    catById,
    savingsIds,
    version,
    enabled: ready && sectionReady,
  });
  const details = useReportDetails({
    cursor,
    cursorKey,
    hideAmounts,
    ready,
    version,
    flow,
    group,
    selectedCat,
  });
  const { retry: retryDetails } = details;
  useLayoutEffect(() => {
    setSelectedDay(null);
    setSheetOpen(false);
    setSelectedCat(null);
    setSelectedAccount(null);
  }, [cursorKey, hideAmounts]);
  // A new period starts at the top. The scroll view itself stays mounted (remounting it rebuilt the charts and
  // hitched), so the jump to the top is explicit.
  const previousPeriod = useRef(cursorKey);
  useLayoutEffect(() => {
    if (previousPeriod.current === cursorKey) return;
    previousPeriod.current = cursorKey;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [cursorKey]);

  // The handlers below keep one identity, so the tabs (which compare their props) are drawn again only for what
  // changed. What they read that changes is read through a ref.
  const breakdownRef = useRef(comparison?.current.categoryBreakdown);
  useEffect(() => {
    breakdownRef.current = comparison?.current.categoryBreakdown;
  });
  // A day's sheet opens from a story or a biggest spend.
  const closeDay = useCallback(() => setSheetOpen(false), []);
  const showBiggestDay = useCallback((iso: string) => {
    setSelectedDay(iso);
    setSheetOpen(true);
  }, []);
  const pickCategory = useCallback((id: string) => {
    setSelectedCat(id);
    if ((breakdownRef.current ?? []).findIndex((c) => c.categoryId === id) >= CATEGORIES_COLLAPSED) {
      setCatExpanded(true);
    }
  }, []);
  const onStoryAction = useCallback(
    (a: StoryAction) => {
      if (a.type === 'day') {
        setSelectedDay(a.iso);
        setSheetOpen(true);
        return;
      }
      setGroup('category');
      setFlow('expense');
      if (a.type === 'category') pickCategory(a.id);
      else setSelectedCat(null);
      scrollToSection('cats');
    },
    [pickCategory, scrollToSection]
  );
  // A category opens its own page (app/category/[id].tsx), on this same period.
  const openCategory = useCallback(
    (categoryId: string) => {
      const href = isCustomWindow(cursor)
        ? `/category/${categoryId}?g=custom&from=${cursor.start}&to=${cursor.end}`
        : `/category/${categoryId}?g=${cursor.granularity}&o=${cursor.offset}`;
      router.push(href);
    },
    [cursor]
  );
  const openBreakdownCategory = useCallback(
    (c: CategoryBreakdownItem) => openCategory(c.categoryId),
    [openCategory]
  );
  const changeFlow = useCallback((f: 'expense' | 'income') => {
    setFlow(f);
    setCatExpanded(false);
    setSelectedCat(null);
    setSelectedAccount(null);
  }, []);
  const changeGroup = useCallback((g: CategoryGroup) => {
    setGroup(g);
    setCatExpanded(false);
    setSelectedCat(null);
    setSelectedAccount(null);
  }, []);
  const openLabels = useCallback(() => setLabelsOpen(true), []);
  const closeLabels = useCallback(() => setLabelsOpen(false), []);
  const toggleExpanded = useCallback(() => setCatExpanded((v) => !v), []);
  const selectCategory = useCallback(
    (c: CategoryBreakdownItem) => setSelectedCat((id) => (id === c.categoryId ? null : c.categoryId)),
    []
  );
  const selectAccount = useCallback(
    (a: CategoryBreakdownItem) => setSelectedAccount((id) => (id === a.categoryId ? null : a.categoryId)),
    []
  );
  const retryDay = dayEntries.retry;

  // What the tabs share about the period on show.
  const model = useMemo(
    () =>
      comparison
        ? periodModel({ cursor, range, daily, today, expenseMinor: comparison.current.expenseMinor })
        : null,
    [comparison, cursor, range, daily, today]
  );

  // Use the same stable header in loading, error and ready states.
  const header = <Header cursor={cursor} onChange={setCursor} />;
  // While there is no card to carry it, the stepper stands alone so the period can still be changed.
  const loneStepper = (
    <View style={styles.loneStepper}>
      <PeriodStepper cursor={cursor} onChange={setCursor} />
    </View>
  );
  if (status === 'error' && !ready) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        {header}
        {loneStepper}
        <View style={styles.center}>
          <Text style={styles.errTitle}>Couldn&rsquo;t build your report</Text>
          <Text style={styles.errDetail}>{errorText}</Text>
          <PrimaryButton
            title="Try again"
            variant="secondary"
            onPress={() => void load(cursor)}
            style={styles.errRetry}
          />
        </View>
      </View>
    );
  }
  if (!ready || !comparison || !model) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        {header}
        {loneStepper}
        {/* The loading header is in normal flow and already reserves its height. */}
        <View>
          <ReportsSkeleton tab="days" />
        </View>
      </View>
    );
  }
  const { current, previous } = comparison;
  return (
    <View style={styles.container}>
      <HomeWallpaper />
      {header}
      <ScrollView
        ref={scrollRef}
        testID="reports-content"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} {...pullRefreshColors()} />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: theme.layout.screenScrollPad + insets.bottom },
        ]}
      >
        {status === 'error' && (
          <View style={styles.tidyNudge}>
            <Text style={styles.errTitle}>Couldn’t refresh your report</Text>
            <Text style={styles.errDetail}>{errorText}</Text>
            <PrimaryButton title="Retry" variant="secondary" onPress={() => void load(cursor)} />
          </View>
        )}
        {Object.keys(details.errors).length > 0 && (
          <View style={styles.tidyNudge}>
            <Text style={styles.errTitle}>Some report details couldn’t load</Text>
            <Text style={styles.errDetail}>{Object.values(details.errors).join('\n')}</Text>
            <PrimaryButton title="Retry details" variant="secondary" onPress={retryDetails} />
          </View>
        )}
        {sectionError && (
          <View style={styles.tidyNudge}>
            <Text style={styles.errTitle}>Some report details couldn’t load</Text>
            <Text style={styles.errDetail}>{sectionError}</Text>
            <PrimaryButton title="Retry details" variant="secondary" onPress={retrySection} />
          </View>
        )}
        <View onLayout={(e) => (sectionY.current.base = e.nativeEvent.layout.y)}>
          <SolidFade>
            {/* The page reads top to bottom: how the period went, what is worth a look, where the money went, which
              days and which spends, then the longer trends. */}
            <OverviewTab
              onPeriodChange={setCursor}
              part="summary"
              cursor={cursor}
              range={range}
              periodName={model.periodName}
              custom={model.custom}
              isYear={model.isYear}
              byMonth={model.byMonth}
              daysInPeriod={model.daysInPeriod}
              cursorKey={cursorKey}
              today={today}
              current={current}
              previous={previous}
              detailsReady={sectionReady}
              detailsFailed={sectionError != null}
              daily={daily}
              facts={model.facts}
              budget={budget}
              catById={catById}
              selectedDay={selectedDay}
              inspectIso={inspectIso}
              dayTx={dayEntries.txs}
              dayError={dayEntries.error}
              sheetOpen={sheetOpen}
              largest={details.largest}
              largestKey={details.largestKey}
              largestError={details.errors.largest}
              onCloseSheet={closeDay}
              onStoryAction={onStoryAction}
              onShowBiggestDay={showBiggestDay}
              onRetryDay={retryDay}
            />
            <View onLayout={(e) => (sectionY.current.cats = e.nativeEvent.layout.y)}>
              <BreakdownTab
                cursor={cursor}
                range={range}
                periodName={model.periodName}
                custom={model.custom}
                today={today}
                flow={flow}
                group={group}
                current={current}
                previous={previous}
                catById={catById}
                startingBalanceNames={startingBalanceNames}
                selectedCat={selectedCat}
                selectedAccount={selectedAccount}
                expanded={catExpanded}
                split={details.split}
                splitError={details.errors.split}
                accounts={details.accounts}
                accountsKey={details.accountsKey}
                accountsError={details.errors.accounts}
                labelsOpen={labelsOpen}
                onFlow={changeFlow}
                onGroup={changeGroup}
                onOpenLabels={openLabels}
                onCloseLabels={closeLabels}
                onToggleExpanded={toggleExpanded}
                onSelectCategory={selectCategory}
                onSelectAccount={selectAccount}
                onRetrySplit={retryDetails}
                onOpenCategory={openBreakdownCategory}
              />
            </View>
            <View onLayout={(e) => (sectionY.current.days = e.nativeEvent.layout.y)}>
              <OverviewTab
                onPeriodChange={setCursor}
                part="days"
                cursor={cursor}
                range={range}
                periodName={model.periodName}
                custom={model.custom}
                isYear={model.isYear}
                byMonth={model.byMonth}
                daysInPeriod={model.daysInPeriod}
                cursorKey={cursorKey}
                today={today}
                current={current}
                previous={previous}
                detailsReady={sectionReady}
                detailsFailed={sectionError != null}
                daily={daily}
                facts={model.facts}
                budget={budget}
                catById={catById}
                selectedDay={selectedDay}
                inspectIso={inspectIso}
                dayTx={dayEntries.txs}
                dayError={dayEntries.error}
                sheetOpen={sheetOpen}
                largest={details.largest}
                largestKey={details.largestKey}
                largestError={details.errors.largest}
                onCloseSheet={closeDay}
                onStoryAction={onStoryAction}
                onShowBiggestDay={showBiggestDay}
                onRetryDay={retryDay}
              />
            </View>
            {trendsError && (
              <View style={styles.tidyNudge}>
                <Text style={styles.errTitle}>
                  {trendsReady ? 'Could not refresh trends' : 'Could not load trends'}
                </Text>
                <Text style={styles.errDetail}>{trendsError}</Text>
                <PrimaryButton title="Retry trends" variant="secondary" onPress={retryTrends} />
              </View>
            )}
            {trendsReady ? (
              <TrendsTab
                cursor={cursor}
                range={range}
                cursorKey={cursorKey}
                periodName={model.periodName}
                daysInPeriod={model.daysInPeriod}
                today={today}
                spentMinor={current.expenseMinor}
                trend={trend}
                netWorthTrend={netWorthTrend}
                cashFlow={cashFlow}
                catTracks={catTracks}
                catById={catById}
                facts={sectionReady ? model.facts : null}
                onStepCursor={setCursor}
                onOpenCategory={openCategory}
              />
            ) : trendsError ? null : (
              <ReportsSkeleton tab="trends" inline />
            )}
          </SolidFade>
        </View>
      </ScrollView>
    </View>
  );
}
