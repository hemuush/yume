import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';
import { SpendingCalendar } from './SpendingCalendar';
import { memo, useCallback, useMemo } from 'react';
import { RunningSpend, type SpendSeries } from './RunningSpend';
import { previousWindowRange } from '@/lib/period';
import { ActivityIndicator, View } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState } from '@/components/EmptyState';
import { REPORT_LIGHT } from '@/components/SoftLight';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import type { DailyExpensePoint, LargestExpense, PeriodComparison } from '@/db/reports';
import { weekdayDayLongMonth } from '@/lib/dateLabels';
import { roundedMinor } from '@/lib/round';
import { isCustomWindow, type ReportWindow } from '@/lib/period';
import { WhatChanged } from './WhatChanged';
import type { CategoryChange, SpendFilter } from './whatChanged';
import type { ComparisonBasis } from './useReportsData';
import type { Category, DateRange, Transaction } from '@/types';
import { BiggestSpends } from './BiggestSpends';
import { DayCard } from './DayCard';
import { ReportHero } from './ReportHero';
import { MoneyFlow, type FlowDestination, type OverviewChart } from './MoneyFlow';
import { ReportInsights } from './ReportInsights';
import { CardRowsSkeleton } from '@/components/ListSkeleton';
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
const Hero = memo(ReportHero);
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
  cursorKey,
  today,
  current,
  previous,
  comparedTo,
  sameDays,
  inProgress,
  basis,
  onBasis,
  wholeLabel,
  filter,
  onFilter,
  onPickChange,
  detailsReady,
  detailsFailed,
  daily,
  series,
  chart,
  onChart,
  facts,
  budget,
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
  onOpenEntry,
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
  cursorKey: string;
  /** Today's date (ISO). */
  today: string;
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  /** What `previous` is called: "by 22 Nov", "the month before". */
  comparedTo: string;
  sameDays: boolean;
  inProgress: boolean;
  basis: ComparisonBasis;
  onBasis: (basis: ComparisonBasis) => void;
  wholeLabel: string;
  filter: SpendFilter;
  onFilter: (filter: SpendFilter) => void;
  onPickChange: (change: CategoryChange) => void;
  detailsReady: boolean;
  detailsFailed: boolean;
  daily: DailyExpensePoint[];
  series?: SpendSeries | null;
  chart: OverviewChart;
  onChart: (chart: OverviewChart) => void;
  facts: DaySpendFacts;
  budget: BudgetCover | null;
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
  onOpenEntry: (tx: Transaction) => void;
}) {
  const plotWidth = Math.max(0, useContentWidth() - 2 * SCREEN.gutter);
  const dispExpense = roundedMinor(current.expenseMinor);
  const hasSpend = current.expenseMinor !== 0;
  // A period with money in but nothing spent still has an Income breakdown and Trends to show.
  const hasData = hasSpend || current.incomeMinor > 0;

  // The period "in short" as expandable insights (see buildStoryCards). The daily
  // pattern reads describe a month's shape, so a year view gets none.
  const stories = useMemo(() => {
    if (!detailsReady || !hasSpend) return [];
    const { recurringMinor, discretionaryMinor } = recurringVsDiscretionary(current.categoryBreakdown);
    return buildStoryCards({
      categories: current.categoryBreakdown,
      // What changed, above, names every category that moved.
      mover: null,
      comparisonLabel: comparedTo,
      patterns: byMonth ? [] : patternFacts(daily, range, today),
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
    comparedTo,
    cursor,
    custom,
    isYear,
    byMonth,
    daily,
    range,
    today,
    facts,
  ]);

  const iconOf = useCallback((id: string) => catById.get(id)?.icon, [catById]);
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
          />
        ) : (
          !detailsFailed && <Skeleton height={176} width={plotWidth} radius={14} />
        ))
      }
      preferredChart={chart}
      onChart={onChart}
      iconOf={iconOf}
      calendar={
        cursor.granularity === 'month' && (series || !detailsFailed) ? (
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
      comparedTo={comparedTo}
      sameDays={sameDays}
      inProgress={inProgress}
      perDayMinor={detailsReady && facts.countedDays > 0 ? facts.perDayMinor : null}
      below={
        // Only once there is an earlier period to set this one against.
        (series?.previous?.length ?? 0) > 0 && (
          <WhatChanged
            current={current}
            previous={previous}
            comparedTo={comparedTo}
            inProgress={inProgress}
            basis={basis}
            onBasis={onBasis}
            wholeLabel={wholeLabel}
            filter={filter}
            onFilter={onFilter}
            catById={catById}
            onPick={onPickChange}
          />
        )
      }
    >
      <Hero
        animKey={cursorKey}
        periodName={periodName}
        inProgress={inProgress}
        spentMinor={dispExpense}
        previousSpentMinor={roundedMinor(previous.expenseMinor)}
        perDayMinor={detailsReady && facts.countedDays > 0 ? facts.perDayMinor : null}
        budget={budget}
        incomeMinor={roundedMinor(current.incomeMinor)}
        previousIncomeMinor={roundedMinor(previous.incomeMinor)}
        comparedTo={comparedTo}
        sameDays={sameDays}
      />
    </MoneyFlow>
  );

  const daySheet = sheetOpen && (
    <ModalSheet
      visible
      onClose={onCloseSheet}
      title={weekdayDayLongMonth(inspectIso)}
      subtitle={
        dayTx && dayTx.length > 0 ? `${dayTx.length} ${dayTx.length === 1 ? 'entry' : 'entries'}` : undefined
      }
    >
      <DayCard txs={dayTx} catById={catById} error={dayError} onRetry={onRetryDay} onOpen={onOpenEntry} />
    </ModalSheet>
  );
  if (!hasSpend) {
    const showCalendar =
      cursor.granularity === 'month' && chart === 'Calendar' && (!!series || !detailsFailed);
    const hasActivity =
      hasData ||
      current.categoryBreakdown.length > 0 ||
      !!current.excessRefundMinor ||
      !!series?.current.length;
    return (
      <>
        {(showCalendar || hasActivity) && summary}
        {daySheet}
        {!showCalendar && !hasActivity && (
          <EmptyState scene="chart" title="Nothing spent in this period" lightHeight={REPORT_LIGHT} />
        )}
      </>
    );
  }
  if (!detailsReady)
    return (
      <>
        {summary}
        {!detailsFailed && (
          // The card brings its own side margin; this page already has one.
          <View style={{ marginHorizontal: -SCREEN.gutter }}>
            <CardRowsSkeleton rows={2} subtitle />
          </View>
        )}
        {daySheet}
      </>
    );
  return (
    <>
      {summary}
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
