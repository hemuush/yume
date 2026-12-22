import { usePullRefresh } from '@/hooks/usePullRefresh';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView, ScrollViewInstance, RefreshControl } from 'react-native';
import { ScaleButton } from '@/components/ScaleButton';
import Feather from '@expo/vector-icons/Feather';
import { SolidFade } from '@/components/SolidFade';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { isIsoDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import {
  CURRENT_PERIOD,
  canStepWindowForward,
  isCustomWindow,
  stepWindow,
  type ReportWindow,
} from '@/lib/period';
import { theme } from '@/constants/theme';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { ReportError } from '@/features/reports/ReportError';
import { BreakdownTab } from '@/features/reports/BreakdownTab';
import type { HistoryMetric } from '@/features/reports/ReportTrends';
import { OverviewTab } from '@/features/reports/OverviewTab';
import { periodModel } from '@/features/reports/periodModel';

import { ReportsHeader } from '@/features/reports/ReportsHeader';
import { ReportsSkeleton } from '@/features/reports/ReportsSkeleton';
import { TrendsTab } from '@/features/reports/TrendsTab';
import { useReportDetails, type CategoryGroup } from '@/features/reports/useReportDetails';
import { monthPace } from '@/lib/pace';
import { useReportsData } from '@/features/reports/useReportsData';
import { styles } from '@/features/reports/reports.styles';
import type { CategoryBreakdownItem, DailyExpensePoint } from '@/db/reports';
const pages = [
  { label: 'Overview', value: 'summary' },
  { label: 'Breakdown', value: 'cats' },
  { label: 'History', value: 'trends' },
] satisfies { label: string; value: 'summary' | 'cats' | 'trends' }[];

const NO_DAILY: DailyExpensePoint[] = [];
const Header = memo(ReportsHeader);

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<(typeof pages)[number]['value']>('summary');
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

  // Keep the chosen view while switching months.
  const [metric, setMetric] = useState<HistoryMetric>('spend');
  // The category opened from Overview's block, and where the page was when it opened.
  const [openBlock, setOpenBlock] = useState<string | null>(null);
  const scrollY = useRef(0);
  const blockY = useRef(0);
  const returning = useRef(false);
  const reduceMotion = useReduceMotion();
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
  const data = useReportsData(cursor);
  // The header is in normal flow here, so the spinner needs no offset.
  const pull = usePullRefresh(data.reload, 0);
  // A hairline under the tabs once the report has moved beneath them.
  const [scrolled, setScrolled] = useState(false);
  const {
    hideAmounts,
    comparison,
    categories,
    budget,
    budgetRows,
    monthInputs,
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
  const { range, today, reload: reloadData } = data;
  // A new period starts clean: no day open, no filter, no category picked.
  const cursorKey = `${cursor.granularity}|${range.start}|${range.end}`;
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
    setCatExpanded(false);
    setOpenBlock(null);
    setSelectedCat(null);
    setSelectedAccount(null);
  }, [cursorKey, hideAmounts]);

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    setScrolled(false);
  }, [page, cursorKey]);

  // The handlers below keep one identity, so the tabs (which compare their props) are drawn again only for what
  // changed. What they read that changes is read through a ref.
  // A category's tile grows into its page in place, from the top; closing it returns to where the page was.
  const showBlock = useCallback(
    (categoryId: string) => {
      blockY.current = scrollY.current;
      setOpenBlock(categoryId);
      scrollRef.current?.scrollTo({ y: 0, animated: !reduceMotion });
    },
    [reduceMotion]
  );
  const closeBlock = useCallback(() => {
    returning.current = true;
    setOpenBlock(null);
  }, []);
  // Once the block is back in the page, which is then as tall as it was.
  useEffect(() => {
    if (openBlock || !returning.current) return;
    returning.current = false;
    scrollRef.current?.scrollTo({ y: blockY.current, animated: !reduceMotion });
  }, [openBlock, reduceMotion]);
  const reloadReport = useCallback(() => void reloadData(), [reloadData]);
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
  const openBreakdown = useCallback(() => {
    changeFlow('expense');
    setGroup('category');
    setCatExpanded(true);
    setPage('cats');
  }, [changeFlow]);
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
  const stepPeriod = useCallback(
    (direction: -1 | 1) => {
      if (direction > 0 && !canStepWindowForward(cursor)) return;
      haptics.tap();
      setCursor(stepWindow(cursor, direction));
    },
    [cursor]
  );
  // What the tabs share about the period on show.
  const model = useMemo(
    () =>
      comparison
        ? periodModel({
            cursor,
            range,
            daily: data.daily ?? NO_DAILY,
            today,
            expenseMinor: comparison.current.expenseMinor - (comparison.current.excessRefundMinor ?? 0),
          })
        : null,
    [comparison, cursor, range, data.daily, today]
  );

  // Use the same stable header in loading, error and ready states.
  const runningMonth = cursor.granularity === 'month' && cursor.offset === 0;
  // One month-end estimate for Overview and History: bills still due are added once, never averaged over days.
  const estimateMinor =
    runningMonth && monthInputs && model
      ? monthPace({
          spentMinor: model.facts.spentToDateMinor + model.facts.laterMinor,
          everydaySpentMinor: monthInputs.everydaySpentMinor,
          dueRestOfMonthMinor: monthInputs.stillDueMinor,
          today,
        })
      : null;

  const header = (
    <>
      <Header
        key={today}
        cursor={cursor}
        onChange={setCursor}
        onBack={page === 'summary' && openBlock ? closeBlock : undefined}
      />
      <View style={[styles.pageTabs, scrolled && styles.pageTabsScrolled]}>
        <SegmentedControl ledgerStyle options={pages} value={page} onChange={setPage} />
      </View>
    </>
  );
  if (status === 'error' && !ready) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        {header}
        <ScreenLoadError
          embedded
          title="Reports"
          message={errorText ?? 'Couldn’t build your report.'}
          onRetry={() => void load(cursor)}
        />
      </View>
    );
  }
  if (!ready || !comparison || !model) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        {header}
        {/* The loading header is in normal flow and already reserves its height. */}
        <View>
          <ReportsSkeleton tab={page === 'summary' ? 'days' : page} />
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
        showsVerticalScrollIndicator={false}
        ref={scrollRef}
        testID="reports-content"
        scrollEventThrottle={32}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
          setScrolled(scrollY.current > 4);
        }}
        refreshControl={<RefreshControl {...pull} />}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: theme.layout.screenScrollPad + insets.bottom },
        ]}
      >
        {cursor.granularity !== 'custom' && cursor.offset !== 0 && (
          <ScaleButton
            style={styles.backToSummary}
            accessibilityRole="button"
            accessibilityLabel={`Return to this ${cursor.granularity}`}
            onPress={() => setCursor({ ...cursor, offset: 0 })}
          >
            <Feather name="rotate-ccw" size={14} color={theme.colors.link} />
            <Text style={styles.summaryLink}>This {cursor.granularity}</Text>
          </ScaleButton>
        )}
        {status === 'error' && (
          <ReportError
            title="Couldn’t refresh your report"
            detail={errorText}
            action="Retry"
            onRetry={() => void load(cursor)}
          />
        )}
        {page !== 'trends' && Object.keys(details.errors).length > 0 && (
          <ReportError
            title="Some report details couldn’t load"
            detail={Object.values(details.errors).join('\n')}
            action="Retry details"
            onRetry={retryDetails}
          />
        )}
        {page !== 'trends' && sectionError && (
          <ReportError
            title="Some report details couldn’t load"
            detail={sectionError}
            action="Retry details"
            onRetry={retrySection}
          />
        )}
        <SolidFade key={page}>
          {page === 'summary' ? (
            <OverviewTab
              key={cursorKey}
              cursor={cursor}
              range={range}
              periodName={model.periodName}
              byMonth={model.byMonth}
              today={today}
              current={current}
              previous={previous}
              detailsReady={sectionReady}
              detailsFailed={sectionError != null}
              budget={budget}
              budgetRows={budgetRows}
              monthInputs={runningMonth ? monthInputs : null}
              categories={categories}
              catById={catById}
              version={version}
              openId={openBlock}
              onOpen={showBlock}
              onClose={closeBlock}
              onOpenCategory={openCategory}
              onBreakdown={openBreakdown}
              onChanged={reloadReport}
              onStep={stepPeriod}
            />
          ) : page === 'cats' ? (
            <View testID="reports-cats">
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
                onGroup={changeGroup}
                onFlow={changeFlow}
                onOpenLabels={openLabels}
                onCloseLabels={closeLabels}
                onToggleExpanded={toggleExpanded}
                onSelectCategory={selectCategory}
                onSelectAccount={selectAccount}
                onRetrySplit={retryDetails}
                onOpenCategory={openBreakdownCategory}
              />
            </View>
          ) : (
            <View testID="reports-trends">
              {trendsError && (
                <ReportError
                  title={trendsReady ? 'Couldn’t refresh trends' : 'Couldn’t load trends'}
                  detail={trendsError}
                  action="Retry trends"
                  onRetry={retryTrends}
                />
              )}
              {trendsReady ? (
                <TrendsTab
                  metric={metric}
                  onMetric={setMetric}
                  cursor={cursor}
                  range={range}
                  cursorKey={cursorKey}
                  periodName={model.periodName}
                  estimateMinor={estimateMinor}
                  today={today}
                  spentMinor={current.expenseMinor}
                  trend={trend}
                  netWorthTrend={netWorthTrend}
                  cashFlow={cashFlow}
                  catTracks={catTracks}
                  catById={catById}
                  onStepCursor={(next) => {
                    setCursor(next);
                    setPage('summary');
                  }}
                  onOpenCategory={openCategory}
                />
              ) : trendsError ? null : (
                <ReportsSkeleton tab="trends" inline />
              )}
            </View>
          )}
        </SolidFade>
      </ScrollView>
    </View>
  );
}
