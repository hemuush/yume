import { SpendingCalendar } from './SpendingCalendar';
import { memo, useMemo } from 'react';
import { RunningSpend, type SpendSeries } from './RunningSpend';
import { previousWindowRange } from '@/lib/period';
import { ActivityIndicator, View } from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { ModalSheet } from '@/components/ModalSheet';
import { theme } from '@/constants/theme';
import type { DailyExpensePoint, LargestExpense, PeriodComparison } from '@/db/reports';
import { findTopGrowingCategory } from '@/db/reports';
import { parseLocalIsoDate } from '@/lib/date';
import { roundedMinor } from '@/lib/round';
import { isCustomWindow, previousPeriodLabel, type ReportWindow } from '@/lib/period';
import type { Category, DateRange, Transaction } from '@/types';
import { BiggestSpends } from './BiggestSpends';
import { DayCard } from './DayCard';
import { ReportHero } from './ReportHero';
import { MoneyFlow, type FlowDestination } from './MoneyFlow';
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
const Hero = memo(ReportHero);
const Insights = memo(ReportInsights);
const Biggest = memo(BiggestSpends);

/**
 * Reports' "Overview": the period's spending in one line, the "worth a look" cards and the biggest single
 * spends. It compares its props by identity, so the biggest spends landing redraws what changed and not the cards
 * beside it.
 */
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
  calendarOpen = false,
  toggleCalendar,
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
  onOpen,
  onJump,
  part,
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
  calendarOpen?: boolean;
  toggleCalendar?: () => void;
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
  /** The page draws Overview in two places: the summary first, then insights and biggest spends below the breakdown. */
  part: 'summary' | 'days';
}) {
  const dispExpense = roundedMinor(current.expenseMinor);
  const hasSpend = current.expenseMinor !== 0;
  // A period with money in but nothing spent still has an Income breakdown and Trends to show.
  const hasData = hasSpend || current.incomeMinor > 0;
  const inProgress = range.end >= today;

  // With a category chosen from the breakdown nothing narrows the day lists any more: they show the whole period.
  const shownDayTx = dayTx;
  // The period "in short" as expandable insights (see buildStoryCards). The daily
  // pattern reads describe a month's shape, so a year view gets none.
  const stories = useMemo(() => {
    if (part !== 'days' || !detailsReady || !hasSpend) return [];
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
          }
        : null,
      comparisonLabel: isCustomWindow(cursor) ? 'the period before' : previousPeriodLabel(cursor),
      patterns: byMonth ? [] : patternFacts(daily, daysInPeriod, range, today),
      recurringMinor,
      discretionaryMinor,
      spendDays: facts.spendDays,
      isCurrentPeriod: isCustomWindow(cursor) ? range.end >= today : cursor.offset === 0,
      unit: custom ? 'period' : isYear ? 'year' : 'month',
    });
  }, [
    part,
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
  ]);

  const prior = useMemo(() => previousWindowRange(cursor), [cursor]);
  const summary = part === 'summary' && (
    <MoneyFlow
      key={cursorKey}
      days={calendarOpen}
      toggleCalendar={toggleCalendar}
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
    >
      <Hero
        animKey={cursorKey}
        timeline={
          hasSpend &&
          (series ? (
            <RunningSpend key={cursorKey} series={series} range={range} prior={prior} today={today} />
          ) : (
            !detailsFailed && <View style={{ height: 176 }} />
          ))
        }

        periodName={periodName}
        inProgress={inProgress}
        spentMinor={dispExpense}
        previousSpentMinor={roundedMinor(previous.expenseMinor)}
        perDayMinor={detailsReady && facts.countedDays > 0 ? facts.perDayMinor : null}
        budget={budget}
        incomeMinor={roundedMinor(current.incomeMinor)}
        previousIncomeMinor={roundedMinor(previous.incomeMinor)}
        comparedTo={isCustomWindow(cursor) ? 'the period before' : previousPeriodLabel(cursor)}
      />
    </MoneyFlow>
  );

  const daySheet = part === 'days' && sheetOpen && (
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
    if (part === 'days') return daySheet || null;
    const showCalendar = cursor.granularity === 'month' && calendarOpen && !detailsFailed;
    const hasActivity =
      hasData ||
      current.categoryBreakdown.length > 0 ||
      !!current.excessRefundMinor ||
      !!series?.current.length;
    return (
      <>
        {(showCalendar || hasActivity) && summary}
        {!showCalendar && (
          <EmptyState
            scene="chart"
            title={
              hasActivity && series?.current.length
                ? 'No net spending in this period'
                : 'Nothing spent in this period'
            }
            subtitle={hasActivity ? undefined : 'Use the arrows to look back at an earlier period.'}
          />
        )}
      </>
    );
  }
  if (!detailsReady)
    return part === 'summary' ? (
      <>
        {summary}
        {!detailsFailed && <CardRowsSkeleton rows={2} subtitle />}
      </>
    ) : (
      daySheet || null
    );
  if (part === 'summary') return summary;
  return (
    <>
      <Insights key={cursorKey} title="Worth a look" cards={stories} onAction={onStoryAction} />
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
