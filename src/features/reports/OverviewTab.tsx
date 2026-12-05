import { memo, useMemo } from 'react';
import { ActivityIndicator } from 'react-native';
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
import { ReportInsights } from './ReportInsights';
import { CardRowsSkeleton } from '@/features/home/HomeSkeleton';
import {
  buildStoryCards,
  daySpendFacts,
  patternFacts,
  recurringVsDiscretionary,
  type BudgetCover,
  type StoryAction,
} from './reportsInsights';
import { styles } from './reports.styles';

type DaySpendFacts = ReturnType<typeof daySpendFacts>;

// Each section compares its props by identity; the tab hands them values that keep theirs until what is in them changes.
const Hero = memo(ReportHero);
const Insights = memo(ReportInsights);
const Biggest = memo(BiggestSpends);

const NO_DAYS: DailyExpensePoint[] = [];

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
  facts,
  budget,
  catById,
  catFilter,
  filtered,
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
  facts: DaySpendFacts;
  budget: BudgetCover | null;
  catById: Map<string, Category>;
  /** The category the heatmap is narrowed to. */
  catFilter: string | null;
  /** That category's daily totals; the id says which category they belong to. */
  filtered: { id: string; daily: DailyExpensePoint[] } | null;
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
  onStoryAction: (action: StoryAction) => void;
  onShowBiggestDay: (iso: string) => void;
  onRetryDay: () => void;
  /** The page draws Overview in two places: the summary and insights first, the days and biggest spends further down. */
  part: 'summary' | 'days';
}) {
  const dispExpense = roundedMinor(current.expenseMinor);
  const hasSpend = current.expenseMinor !== 0;
  // A period with money in but nothing spent still has an Income breakdown and Trends to show.
  const hasData = hasSpend || current.incomeMinor > 0;
  const inProgress = range.end >= today;

  const filterId = catFilter;
  const filterCat = filterId ? catById.get(filterId) : undefined;
  const heatDaily = useMemo(
    () => (filterId ? (filtered?.id === filterId ? filtered.daily : NO_DAYS) : daily),
    [filterId, filtered, daily]
  );
  // With a category filter on, the day lists that category's entries (and its subcategories').
  const shownDayTx = useMemo(
    () =>
      dayTx && filterId
        ? dayTx.filter(
            (tx) =>
              tx.categoryId != null &&
              (tx.categoryId === filterId || catById.get(tx.categoryId)?.parentId === filterId)
          )
        : dayTx,
    [dayTx, filterId, catById]
  );
  // The period "in short" as expandable insights (see buildStoryCards). The daily
  // pattern reads describe a month's shape, so a year view gets none.
  const stories = useMemo(() => {
    const topGrowing = findTopGrowingCategory(current.categoryBreakdown, previous.categoryBreakdown);
    const { recurringMinor, discretionaryMinor } = recurringVsDiscretionary(current.categoryBreakdown);
    return buildStoryCards({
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
  }, [current, previous, cursor, custom, isYear, byMonth, daily, daysInPeriod, range, today, facts]);

  // What "Biggest spends" is measured against: the period's spending up to today, or that of the narrowed category.
  const biggestShareOf = useMemo(
    () =>
      filterId
        ? heatDaily.filter((d) => d.date <= today).reduce((sum, d) => sum + d.totalMinor, 0)
        : Math.max(0, dispExpense - facts.laterMinor),
    [filterId, heatDaily, today, dispExpense, facts.laterMinor]
  );

  const summary = (
    <Hero
      animKey={cursorKey}
      periodName={periodName}
      inProgress={inProgress}
      spentMinor={dispExpense}
      perDayMinor={detailsReady && facts.countedDays > 0 ? facts.perDayMinor : null}
      budget={budget}
      incomeMinor={current.incomeMinor}
      previousIncomeMinor={previous.incomeMinor}
      comparedTo={isCustomWindow(cursor) ? 'the period before' : previousPeriodLabel(cursor)}
    />
  );

  if (!hasSpend) {
    if (part === 'days') return null;
    return (
      <>
        {hasData && summary}
        <EmptyState
          title="Nothing spent in this period"
          subtitle={hasData ? undefined : 'Use the arrows to look back at an earlier period.'}
        />
      </>
    );
  }
  if (!detailsReady)
    return part === 'summary' ? (
      <>
        {summary}
        {!detailsFailed && <CardRowsSkeleton rows={2} subtitle />}
      </>
    ) : null;
  if (part === 'summary')
    return (
      <>
        {summary}
        <Insights
          // A new period starts at the first card.
          key={`${range.start}:${range.end}`}
          title="Worth a look"
          cards={stories}
          onAction={onStoryAction}
        />
      </>
    );
  return (
    <>
      {sheetOpen && (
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
      )}

      {!byMonth && (!filterId || filtered?.id === filterId) && (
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
              shareOfMinor={biggestShareOf}
              openIso={selectedDay}
              onOpenDay={onShowBiggestDay}
              inProgress={inProgress}
              scopeName={filterCat?.name}
            />
          )}
        </>
      )}
    </>
  );
});
