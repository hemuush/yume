import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';
import { SpendingCalendar } from './SpendingCalendar';
import { memo, useCallback, useMemo } from 'react';
import { RunningSpend, type SpendSeries } from './RunningSpend';
import { previousWindowRange } from '@/lib/period';
import { View } from 'react-native';
import { useSwipeStep } from '@/hooks/useSwipeStep';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState } from '@/components/EmptyState';
import { ModalSheet } from '@/components/ModalSheet';
import type { LargestExpense, PeriodComparison } from '@/db/reports';
import { parseLocalIsoDate } from '@/lib/date';
import type { ReportWindow } from '@/lib/period';
import type { Category, DateRange, Transaction } from '@/types';
import { BiggestSpends } from './BiggestSpends';
import { DayCard } from './DayCard';
import { OverviewFigures } from './OverviewFigures';
import { WhereItWent } from './WhereItWent';
import { versusLines } from './versus';
import type { BudgetRowLine, MonthInputs } from './useReportsData';
import { MoneyFlow, type FlowDestination, type OverviewChart } from './MoneyFlow';
import { monthOutlook } from './outlook';
import { CardRowsSkeleton } from '@/features/home/HomeSkeleton';
import type { BudgetCover } from './reportsInsights';

import type { periodModel } from './periodModel';
type DaySpendFacts = ReturnType<typeof periodModel>['facts'];

// Each section compares its props by identity; the tab hands them values that keep theirs until what is in them changes.
const Biggest = memo(BiggestSpends);
const NO_BUDGETS: BudgetRowLine[] = [];

/** The figures, the categories, the charts and the day inspector share a single period. */
export const OverviewTab = memo(function OverviewTab({
  cursor,
  range,
  periodName,
  byMonth,
  cursorKey,
  today,
  current,
  previous,
  detailsReady,
  detailsFailed,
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
  onShowBiggestDay,
  onRetryDay,
  onOpen,
  onJump,
  onStep,
}: {
  cursor: ReportWindow;
  range: DateRange;
  periodName: string;
  /** A year or a long custom range: shown by month, with no daily patterns. */
  byMonth: boolean;
  cursorKey: string;
  /** Today's date (ISO). */
  today: string;
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  detailsReady: boolean;
  detailsFailed: boolean;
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
  onShowBiggestDay: (iso: string) => void;
  onRetryDay: () => void;
  /** A sideways swipe over the figures: -1 is the period before, 1 the one after. */
  onStep: (direction: -1 | 1) => void;
}) {
  const plotWidth = Math.max(0, useContentWidth() - 2 * SCREEN.gutter - 28);
  const hasSpend = current.expenseMinor !== 0;
  // A period with money in but nothing spent still has an Income breakdown and Trends to show.
  const hasData = hasSpend || current.incomeMinor > 0;
  const inProgress = range.end >= today;

  // A running month with income and enough days behind it opens on where it is heading.
  const runningMonth = cursor.granularity === 'month' && cursor.offset === 0;
  const spentMinor = facts.spentToDateMinor + facts.laterMinor;
  const outlook = useMemo(
    () =>
      runningMonth && detailsReady && monthInputs
        ? monthOutlook({
            today,
            incomeMinor: current.incomeMinor,
            spentMinor,
            stillDueMinor: monthInputs.stillDueMinor,
            estimateMinor,
          })
        : null,
    [runningMonth, detailsReady, monthInputs, today, current.incomeMinor, spentMinor, estimateMinor]
  );

  const swipe = useSwipeStep(
    () => onStep(-1),
    () => onStep(1)
  );
  const prior = useMemo(() => previousWindowRange(cursor), [cursor]);
  // Stable values, so opening a day or switching a chart leaves the figures and categories alone.
  const versus = useMemo(
    () => versusLines({ cursor, inProgress, current, previous }),
    [cursor, inProgress, current, previous]
  );
  const iconOf = useCallback((id: string) => catById.get(id)?.icon, [catById]);
  const openBreakdown = useCallback(() => onJump('cats'), [onJump]);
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
      inProgress={inProgress}
      byMonth={byMonth}
      onJump={onJump}
      onOpen={onOpen}
    />
  );

  const where = (
    <WhereItWent
      key={cursorKey}
      categories={current.categoryBreakdown}
      budget={detailsReady ? budget : null}
      budgetRows={detailsReady ? budgetRows : NO_BUDGETS}
      iconOf={iconOf}
      onOpen={onOpen}
      onBreakdown={openBreakdown}
    />
  );
  const figures = (
    <View {...swipe.panHandlers}>
      <OverviewFigures
        current={current}
        outlook={outlook}
        running={runningMonth}
        waiting={runningMonth && !detailsReady && !detailsFailed}
        inputs={monthInputs}
        estimateMinor={estimateMinor}
        spentToDateMinor={facts.spentToDateMinor}
        countedDays={facts.countedDays}
        byMonth={byMonth}
        inProgress={inProgress}
        range={range}
        today={today}
        periodName={periodName}
        points={series?.current}
        versus={versus}
        onJump={onJump}
      />
      {where}
    </View>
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
        dayTx && dayTx.length > 0 ? `${dayTx.length} ${dayTx.length === 1 ? 'entry' : 'entries'}` : undefined
      }
    >
      <DayCard
        embedded
        iso={inspectIso}
        txs={dayTx}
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
        {showCalendar || hasActivity ? (
          <>
            {figures}
            {summary}
          </>
        ) : (
          // An empty period still shows its budgets.
          where
        )}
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
        {figures}
        {summary}
        {!detailsFailed && <CardRowsSkeleton rows={2} subtitle />}
        {daySheet}
      </>
    );
  return (
    <>
      {figures}
      {summary}
      {daySheet}
      {!byMonth && (
        <>
          {!largest || largest.key !== largestKey ? (
            !largestError && <CardRowsSkeleton rows={3} subtitle />
          ) : (
            <Biggest
              key={largestKey}
              items={largest.items}
              catById={catById}
              openIso={selectedDay}
              onOpenDay={onShowBiggestDay}
            />
          )}
        </>
      )}
    </>
  );
});
