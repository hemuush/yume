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
import type { LargestExpense, PeriodComparison } from '@/db/reports';
import { parseLocalIsoDate } from '@/lib/date';
import type { ReportWindow } from '@/lib/period';
import type { Category, DateRange, Transaction } from '@/types';
import { BiggestSpends } from './BiggestSpends';
import { DayCard } from './DayCard';
import { MonthStrip } from './MonthStrip';
import { BudgetsBlock } from './BudgetsBlock';
import { versusLines } from './versus';
import type { BudgetRowLine, MonthInputs } from './useReportsData';
import { MoneyFlow, type FlowDestination, type OverviewChart } from './MoneyFlow';
import { MonthOutlook } from './MonthOutlook';
import { monthOutlook } from './outlook';
import { CardRowsSkeleton } from '@/features/home/HomeSkeleton';
import type { BudgetCover } from './reportsInsights';
import { styles } from './reports.styles';

import type { periodModel } from './periodModel';
type DaySpendFacts = ReturnType<typeof periodModel>['facts'];

// Each section compares its props by identity; the tab hands them values that keep theirs until what is in them changes.
const Biggest = memo(BiggestSpends);

/** How much of today's month has gone, today counted. */
function monthShare(today: string): number {
  const [year, month, day] = today.split('-').map(Number);
  return day / new Date(year, month, 0).getDate();
}

/** The statement, interactive chart, budgets and day inspector share a single period. */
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
}) {
  const plotWidth = Math.max(0, useContentWidth() - 2 * SCREEN.gutter - 28);
  const hasSpend = current.expenseMinor !== 0;
  // A period with money in but nothing spent still has an Income breakdown and Trends to show.
  const hasData = hasSpend || current.incomeMinor > 0;
  const inProgress = range.end >= today;

  // With a category chosen from the breakdown nothing narrows the day lists any more: they show the whole period.
  const shownDayTx = dayTx;
  // A running month with income and enough days behind it opens on where it is heading.
  const runningMonth = cursor.granularity === 'month' && cursor.offset === 0;
  const outlook =
    runningMonth && detailsReady && monthInputs
      ? monthOutlook({
          today,
          incomeMinor: current.incomeMinor,
          spentMinor: facts.spentToDateMinor + facts.laterMinor,
          stillDueMinor: monthInputs.stillDueMinor,
          estimateMinor,
        })
      : null;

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
      outlook={
        outlook && (
          <MonthOutlook outlook={outlook} onIncome={() => onJump('income')} onSpent={() => onJump('cats')} />
        )
      }
      facts={
        !outlook && (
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
        )
      }
    />
  );

  const budgets = detailsReady && budget && (
    <BudgetsBlock
      key={'budgets:' + cursorKey}
      budget={budget}
      rows={budgetRows}
      todayShare={runningMonth ? monthShare(today) : undefined}
    />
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
              openIso={selectedDay}
              onOpenDay={onShowBiggestDay}
            />
          )}
        </>
      )}
    </>
  );
});
