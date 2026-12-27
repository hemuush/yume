import { usePullRefresh } from '@/hooks/usePullRefresh';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView, ScrollViewInstance, RefreshControl } from 'react-native';
import { ScaleButton } from '@/components/ScaleButton';
import Feather from '@expo/vector-icons/Feather';
import { SolidFade } from '@/components/SolidFade';
import { router, useLocalSearchParams } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { isIsoDate } from '@/lib/date';
import { CURRENT_PERIOD, isCustomWindow, type ReportWindow } from '@/lib/period';
import { theme } from '@/constants/theme';
import { HomeWallpaper } from '@/components/HomeWallpaper';
import { SheetTabs } from '@/components/SheetTabs';
import { BreakdownTab } from './BreakdownTab';
import type { HistoryMetric } from './ReportTrends';
import type { FlowDestination, OverviewChart } from './MoneyFlow';
import { OverviewTab } from './OverviewTab';
import { periodModel } from './periodModel';
import { TransactionDetailModal } from '@/features/transactions/TransactionDetailModal';
import { listAccounts } from '@/db/ledger';
import type { Account, Transaction } from '@/types';

import { ReportsHeader } from './ReportsHeader';
import { ReportsSkeleton } from './ReportsSkeleton';
import { TrendsTab } from './TrendsTab';
import { useDayEntries } from './useDayEntries';
import { useReportDetails, type CategoryGroup } from './useReportDetails';
import { useReportsData } from './useReportsData';
import type { StoryAction } from './reportsInsights';
import { styles } from './reports.styles';
import type { CategoryBreakdownItem } from '@/db/reports';
const pages = [
  { label: 'Overview', value: 'summary' },
  { label: 'Breakdown', value: 'cats' },
  { label: 'History', value: 'trends' },
] satisfies { label: string; value: 'summary' | 'cats' | 'trends' }[];

/** Rows shown before "N more" in Categories (CategoryList's own limit). */
const CATEGORIES_COLLAPSED = 5;

/** The period a report link asks for, or null when it names none or a bad one. */
function linkedWindow(month?: string, from?: string, to?: string): ReportWindow | null {
  if (isIsoDate(from) && isIsoDate(to) && from <= to) return { granularity: 'custom', start: from, end: to };
  const offset = month == null ? NaN : Number(month);
  return Number.isInteger(offset) && offset <= 0 && offset >= -120 ? { granularity: 'month', offset } : null;
}

const sameWindow = (a: ReportWindow, b: ReportWindow) =>
  isCustomWindow(a)
    ? isCustomWindow(b) && a.start === b.start && a.end === b.end
    : !isCustomWindow(b) && a.granularity === b.granularity && a.offset === b.offset;

const Header = memo(ReportsHeader);

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<(typeof pages)[number]['value']>('summary');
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
  // Opened from a link, the first load is already for the linked period.
  const [cursor, setCursor] = useState<ReportWindow>(
    () => linkedWindow(monthParam, fromParam, toParam) ?? CURRENT_PERIOD
  );
  useEffect(() => {
    if (monthParam == null && fromParam == null && toParam == null) return;
    const linked = linkedWindow(monthParam, fromParam, toParam);
    if (linked) setCursor((current) => (sameWindow(current, linked) ? current : linked));
    router.setParams({ month: undefined, from: undefined, to: undefined });
  }, [monthParam, fromParam, toParam]);

  // Keep the chosen view while switching months, but never carry a date between periods.
  const [chart, setChart] = useState<OverviewChart>('Pace');
  const [metric, setMetric] = useState<HistoryMetric>('spend');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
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
  const { range, today } = data;
  // A new period starts clean: no day open, no filter, no category picked.
  const cursorKey = `${cursor.granularity}|${range.start}|${range.end}`;
  // The day under the heatmap's inspector: the one touched last, else today (or the period's last day).
  const inspectIso = selectedDay ?? (range.end < today ? range.end : today);
  const dayEntries = useDayEntries({
    iso: inspectIso,
    hideAmounts,
    catById,
    savingsIds,
    version,
    enabled: ready && sheetOpen,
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
    setCatExpanded(false);
    setSelectedDay(null);
    setSheetOpen(false);
    setSelectedCat(null);
    setSelectedAccount(null);
  }, [cursorKey, hideAmounts]);

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [page, cursorKey]);

  // The handlers below keep one identity, so the tabs (which compare their props) are drawn again only for what
  // changed. What they read that changes is read through a ref.
  const breakdownRef = useRef(comparison?.current.categoryBreakdown);
  useEffect(() => {
    breakdownRef.current = comparison?.current.categoryBreakdown;
  });
  // A day's sheet opens from a story or a biggest spend.
  const closeDay = useCallback(() => setSheetOpen(false), []);
  // A day's entry opens its detail, as in Activity. The day's sheet closes first, so only one sheet is up.
  const [detail, setDetail] = useState<{ tx: Transaction; accounts: Account[] } | null>(null);
  const openEntry = useCallback((tx: Transaction) => {
    void listAccounts(true).then((accounts) => {
      setSheetOpen(false);
      setDetail({ tx, accounts });
    });
  }, []);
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
      setGroup('category');
      setFlow('expense');
      if (a.type === 'category') pickCategory(a.id);
      else setSelectedCat(null);
      setPage('cats');
    },
    [pickCategory]
  );
  // A category opens its own page (app/category/[id].tsx), on this same period.
  const openCategory = useCallback(
    (categoryId: string) => {
      const href = isCustomWindow(cursor)
        ? `/category/${categoryId}?g=custom&from=${cursor.start}&to=${cursor.end}`
        : `/category/${categoryId}?g=${cursor.granularity}&o=${cursor.offset}`;
      pushOnce(href);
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
  const jumpToReport = useCallback(
    (target: FlowDestination) => {
      changeFlow(target === 'income' ? 'income' : 'expense');
      setGroup('category');
      if (target === 'allCategories') setCatExpanded(true);
      setPage('cats');
    },
    [changeFlow]
  );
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
  const signedDaily = data.series?.current ?? daily;
  const model = useMemo(
    () =>
      comparison
        ? periodModel({
            cursor,
            range,
            daily: signedDaily,
            today,
            expenseMinor: comparison.current.expenseMinor - (comparison.current.excessRefundMinor ?? 0),
          })
        : null,
    [comparison, cursor, range, signedDaily, today]
  );

  // Use the same stable header in loading, error and ready states.
  const header = (
    <>
      <Header key={today} cursor={cursor} onChange={setCursor} />
      <View style={styles.pageTabs}>
        <SheetTabs underline options={pages} value={page} onChange={setPage} />
      </View>
    </>
  );
  if (status === 'error' && !ready) {
    return (
      <View style={styles.container}>
        <HomeWallpaper />
        {header}
        <View style={styles.center}>
          <Text style={styles.errTitle}>Couldn&rsquo;t build your report</Text>
          <Text style={styles.errDetail}>{errorText}</Text>
          <PrimaryButton
            title="Retry"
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
          <View style={styles.tidyNudge}>
            <Text style={styles.errTitle}>Couldn’t refresh your report</Text>
            <Text style={styles.errDetail}>{errorText}</Text>
            <PrimaryButton title="Retry" variant="secondary" onPress={() => void load(cursor)} />
          </View>
        )}
        {page !== 'trends' && Object.keys(details.errors).length > 0 && (
          <View style={styles.tidyNudge}>
            <Text style={styles.errTitle}>Some report details couldn’t load</Text>
            <Text style={styles.errDetail}>{Object.values(details.errors).join('\n')}</Text>
            <PrimaryButton title="Retry details" variant="secondary" onPress={retryDetails} />
          </View>
        )}
        {page !== 'trends' && sectionError && (
          <View style={styles.tidyNudge}>
            <Text style={styles.errTitle}>Some report details couldn’t load</Text>
            <Text style={styles.errDetail}>{sectionError}</Text>
            <PrimaryButton title="Retry details" variant="secondary" onPress={retrySection} />
          </View>
        )}
        <SolidFade key={page}>
          {page === 'summary' ? (
            <OverviewTab
              onOpen={openCategory}
              onJump={jumpToReport}

              series={data.series}
              chart={chart}
              onChart={setChart}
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
              onOpenEntry={openEntry}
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
                <View style={styles.tidyNudge}>
                  <Text style={styles.errTitle}>
                    {trendsReady ? 'Couldn’t refresh trends' : 'Couldn’t load trends'}
                  </Text>
                  <Text style={styles.errDetail}>{trendsError}</Text>
                  <PrimaryButton title="Retry trends" variant="secondary" onPress={retryTrends} />
                </View>
              )}
              {trendsReady ? (
                <TrendsTab
                  metric={metric}
                  onMetric={setMetric}
                  cursor={cursor}
                  range={range}
                  cursorKey={cursorKey}
                  today={today}
                  trend={trend}
                  netWorthTrend={netWorthTrend}
                  cashFlow={cashFlow}
                  catTracks={catTracks}
                  catById={catById}
                  spentMinor={current.expenseMinor}
                  paceInputs={sectionReady ? details.paceInputs : null}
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
      {detail && (
        <TransactionDetailModal
          tx={detail.tx}
          accounts={detail.accounts}
          categories={categories}
          onClose={() => setDetail(null)}
          onEdit={(tx) => {
            setDetail(null);
            pushOnce(`/add-transaction?id=${tx.id}`);
          }}
          onChanged={() => {
            setDetail(null);
            void data.reload();
          }}
        />
      )}
    </View>
  );
}
