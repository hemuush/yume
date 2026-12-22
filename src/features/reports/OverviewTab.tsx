import { roundedMinor } from '@/lib/round';
import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';
import { SpendingCalendar } from './SpendingCalendar';
import { memo, useMemo } from 'react';
import { RunningSpend, type SpendSeries } from './RunningSpend';
import { previousWindowRange } from '@/lib/period';
import { ActivityIndicator } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState } from '@/components/EmptyState';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import type { DailyExpensePoint, LargestExpense, PeriodComparison } from '@/db/reports';
import { findTopGrowingCategory } from '@/db/reports';
import { parseLocalIsoDate } from '@/lib/date';
import { isCustomWindow, previousPeriodLabel, type ReportWindow } from '@/lib/period';
import type { Category, DateRange, Transaction } from '@/types';
import { BiggestSpends } from './BiggestSpends';
import { DayCard } from './DayCard';
import { MonthStrip } from './MonthStrip';
import { BudgetsBlock } from './BudgetsBlock';
import { versusLines } from './versus';
import type { BudgetRowLine, MonthInputs } from './useReportsData';
import { MoneyFlow, type FlowDestination, type OverviewChart } from './MoneyFlow';
import { ReportInsights } from './ReportInsights';
import { CardRowsSkeleton } from '@/features/home/HomeSkeleton';
import {
  buildStoryCards,
  patternFacts,
  recurringVsDiscretionary,
  type BudgetCover,
  type StoryAction,
} from './reportsInsights';
import { styles } from './reports.styles';

import type { periodModel } from './periodModel';
type DaySpendFacts = ReturnType<typeof periodModel>['facts'];

// Each section compares its props by identity; the tab hands them values that keep theirs until what is in them changes.
const Insights = memo(ReportInsights);
const Biggest = memo(BiggestSpends);

/** The statement, interactive chart, insights and day inspector share a single period. */
export const OverviewTab = memo(function OverviewTab({
  cursor,
  range,
  periodName,
  custom,
  isYear,
  byMonth,
  daysInPeriod,
  cursorKey,
  today,
  current,
  previous,
  detailsReady,
  detailsFailed,
  daily,
  series,
  chart,
  onChart,
  facts,
  budget,
  budgetRows,
  monthInputs,
  estimateMinor,
  catById,
  selectedDay,
  inspectIso,
  dayTx,
  dayError,
  sheetOpen,
  largest,
  largestKey,
  largestError,
  onCloseSheet,
  onStoryAction,
  onShowBiggestDay,
  onRetryDay,
  onOpen,
  onJump,
}: {
  cursor: ReportWindow;
  range: DateRange;
  periodName: string;
  custom: boolean;
  isYear: boolean;
  /** A year or a long custom range: shown by month, with no daily patterns. */
  byMonth: boolean;
  daysInPeriod: number;
  cursorKey: string;
  /** Today's date (ISO). */
  today: string;
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  detailsReady: boolean;
  detailsFailed: boolean;
  daily: DailyExpensePoint[];
  series?: SpendSeries | null;
  chart: OverviewChart;
  onChart: (chart: OverviewChart) => void;
  facts: DaySpendFacts;
  budget: BudgetCover | null;
  budgetRows: BudgetRowLine[];
  monthInputs: MonthInputs | null;
  estimateMinor: number | null;
  catById: Map<string, Category>;
  selectedDay: string | null;
  /** The day under the inspector. */
  inspectIso: string;
  /** Its entries (null while they load). */
  dayTx: Transaction[] | null;
  dayError: string | null;
  sheetOpen: boolean;
  largest: { key: string; items: LargestExpense[] } | null;
  largestKey: string;
  largestError: string | undefined;
  onCloseSheet: () => void;
  onJump: (target: FlowDestination) => void;
  onOpen: (id: string) => void;
  onStoryAction: (action: StoryAction) => void;
  onShowBiggestDay: (iso: string) => void;
  onRetryDay: () => void;
}) {
  const plotWidth = Math.max(0, useContentWidth() - 2 * SCREEN.gutter - 28);
  const hasSpend = current.expenseMinor !== 0;
  // A period with money in but nothing spent still has an Income breakdown and Trends to show.
  const hasData = hasSpend || current.incomeMinor > 0;
  const inProgress = range.end >= today;

  // With a category chosen from the breakdown nothing narrows the day lists any more: they show the whole period.
  const shownDayTx = dayTx;
  // The period "in short" as expandable insights (see buildStoryCards). The daily
  // pattern reads describe a month's shape, so a year view gets none.
  const stories = useMemo(() => {
    if (!detailsReady || !hasSpend) return [];
    const topGrowing = findTopGrowingCategory(current.categoryBreakdown, previous.categoryBreakdown);
    const { recurringMinor, discretionaryMinor } = recurringVsDiscretionary(current.categoryBreakdown);
    return buildStoryCards({
      categories: current.categoryBreakdown,
      mover: topGrowing
        ? {
            categoryId: topGrowing.categoryId,
            name: topGrowing.name,
            pctChange: topGrowing.pctChange,
            totalMinor:
              current.categoryBreakdown.find((c) => c.categoryId === topGrowing.categoryId)?.totalMinor ?? 0,
            deltaMinor: roundedMinor(
              (current.categoryBreakdown.find((c) => c.categoryId === topGrowing.categoryId)?.totalMinor ??
                0) -
                (previous.categoryBreakdown.find((c) => c.categoryId === topGrowing.categoryId)?.totalMinor ??
                  0)
            ),
          }
        : null,
      comparisonLabel: inProgress
        ? `the same days ${custom ? 'of the period before' : isYear ? 'last year' : 'last month'}`
        : isCustomWindow(cursor)
          ? 'the period before'
          : previousPeriodLabel(cursor),
      patterns: byMonth ? [] : patternFacts(daily, daysInPeriod, range, today),
      recurringMinor,
      discretionaryMinor,
      spendDays: facts.spendDays,
      isCurrentPeriod: isCustomWindow(cursor) ? range.end >= today : cursor.offset === 0,
      unit: custom ? 'period' : isYear ? 'year' : 'month',
    });
  }, [
    detailsReady,
    hasSpend,
    current,
    previous,
    cursor,
    custom,
    isYear,
    byMonth,
    daily,
    daysInPeriod,
    range,
    today,
    facts,
    inProgress,
  ]);

  const prior = useMemo(() => previousWindowRange(cursor), [cursor]);
  const summary = (
    <MoneyFlow
      key={cursorKey}
      timeline={
        hasSpend &&
        (series ? (
          <RunningSpend
            onOpenDay={onShowBiggestDay}
            key={cursorKey}
            series={series}
            range={range}
            prior={prior}
            today={today}
            estimateMinor={estimateMinor}
          />
        ) : (
          !detailsFailed && <Skeleton height={176} width={plotWidth} radius={14} />
        ))
      }
      preferredChart={chart}
      onChart={onChart}
      calendar={
        cursor.granularity === 'month' && !detailsFailed ? (
          <SpendingCalendar
            range={range}
            today={today}
            selected={selectedDay}
            points={series?.current}
            onOpen={onShowBiggestDay}
          />
        ) : null
      }
      current={current}
      previous={previous}
      onJump={onJump}
      onOpen={onOpen}
      periodName={periodName}
      inProgress={inProgress}
      versus={versusLines({ cursor, inProgress, current, previous })}
      facts={
        <MonthStrip
          income={current.incomeMinor}
          spent={facts.spentToDateMinor}
          countedDays={facts.countedDays}
          byMonth={byMonth}
          inProgress={inProgress}
          running={cursor.granularity === 'month' && cursor.offset === 0}
          inputs={monthInputs}
          estimateMinor={estimateMinor}
          ready={detailsReady}
        />
      }
    />
  );

  const budgets = detailsReady && budget && (
    <BudgetsBlock key={'budgets:' + cursorKey} budget={budget} rows={budgetRows} />
  );

  const daySheet = sheetOpen && (
    <ModalSheet
      visible
      ledgerStyle
      onClose={onCloseSheet}
      title={parseLocalIsoDate(inspectIso).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'long',
      })}
      subtitle={
        shownDayTx && shownDayTx.length > 0
          ? `${shownDayTx.length} transaction${shownDayTx.length === 1 ? '' : 's'}`
          : undefined
      }
    >
      <DayCard
        embedded
        iso={inspectIso}
        txs={shownDayTx}
        catById={catById}
        onClose={onCloseSheet}
        error={dayError}
        onRetry={onRetryDay}
      />
    </ModalSheet>
  );
  if (!hasSpend) {
    const showCalendar = cursor.granularity === 'month' && chart === 'Calendar' && !detailsFailed;
    const hasActivity =
      hasData ||
      current.categoryBreakdown.length > 0 ||
      !!current.excessRefundMinor ||
      !!series?.current.length;
    return (
      <>
        {(showCalendar || hasActivity) && summary}
        {budgets}
        {daySheet}
        {!showCalendar && !hasActivity && (
          <EmptyState
            scene="chart"
            title="Nothing spent in this period"
            subtitle="Use the arrows to look back at an earlier period."
          />
        )}
      </>
    );
  }
  if (!detailsReady)
    return (
      <>
        {summary}
        {!detailsFailed && <CardRowsSkeleton rows={2} subtitle />}
        {daySheet}
      </>
    );
  return (
    <>
      {summary}
      {budgets}
      <Insights key={'insights:' + cursorKey} title="Highlights" cards={stories} onAction={onStoryAction} />
      {daySheet}
      {!byMonth && (
        <>
          {!largest || largest.key !== largestKey ? (
            !largestError && (
              <ActivityIndicator
                accessibilityLabel="Loading biggest spends"
                color={theme.colors.ink}
                style={styles.daySpinner}
              />
            )
          ) : (
            <Biggest
              key={largestKey}
              items={largest.items}
              catById={catById}
              shareOfMinor={facts.spentToDateMinor}
              openIso={selectedDay}
              onOpenDay={onShowBiggestDay}
              inProgress={inProgress}
            />
          )}
        </>
      )}
    </>
  );
});
