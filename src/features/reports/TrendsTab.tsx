import { memo, useCallback, useMemo } from 'react';
import type { CashFlowPoint, CategoryTrack, NetWorthPoint, TrendPoint } from '@/db/reports';
import type { ReportWindow } from '@/lib/period';
import { isCustomWindow } from '@/lib/period';
import type { Category, DateRange } from '@/types';
import { CategoryTracks } from './CategoryTracks';
import { ReportTrends, type HistoryMetric } from './ReportTrends';
import { baselineFromTrend, categoriesAgainstUsual, displayedKept, keptSummary } from './reportsInsights';
import { ReportTiles } from './ReportTile';
import { theme } from '@/constants/theme';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { View } from 'react-native';

const Trends = memo(ReportTrends);
const Tracks = memo(CategoryTracks);

/**
 * Reports' "Trends": the months behind the period (spending, cash flow or net worth) and each category against its
 * usual. It compares its props by identity, so nothing on it redraws for a change made on another tab.
 */
export const TrendsTab = memo(function TrendsTab({
  metric,
  onMetric,
  cursor,
  range,
  cursorKey,
  periodName,
  estimateMinor,
  today,
  spentMinor,
  trend,
  netWorthTrend,
  cashFlow,
  catTracks,
  catById,
  onStepCursor,
  onOpenCategory,
}: {
  metric: HistoryMetric;
  onMetric: (metric: HistoryMetric) => void;
  cursor: ReportWindow;
  range: DateRange;
  cursorKey: string;
  periodName: string;
  estimateMinor: number | null;
  /** Today's date (ISO). */
  today: string;
  spentMinor: number;
  trend: TrendPoint[];
  netWorthTrend: NetWorthPoint[];
  cashFlow: CashFlowPoint[];
  catTracks: CategoryTrack[];
  catById: Map<string, Category>;
  /** A point on the trend chart stands for a month: this opens Reports on it. */
  onStepCursor: (cursor: ReportWindow) => void;
  onOpenCategory: (categoryId: string) => void;
}) {
  const baseline = useMemo(() => baselineFromTrend(trend), [trend]);
  const monthInProgress = !isCustomWindow(cursor) && cursor.granularity === 'month' && cursor.offset === 0;
  const historyInProgress =
    cashFlow.filter((p) => p.recorded !== false).at(-1)?.month === today.slice(0, 7) || monthInProgress;
  const rows = useMemo(() => categoriesAgainstUsual(catTracks), [catTracks]);
  const custom = isCustomWindow(cursor);
  const monthLink = useMemo(
    () =>
      custom
        ? undefined
        : (index: number, count: number) => {
            const [endY, endM] = range.end.split('-').map(Number);
            const now = new Date();
            const monthIdx = endY * 12 + (endM - 1) - (count - 1 - index);
            const offset = monthIdx - (now.getFullYear() * 12 + now.getMonth());
            if (offset > 0 || offset < -120) return null;
            if (cursor.granularity === 'month' && offset === cursor.offset) return null;
            const d = new Date(Math.floor(monthIdx / 12), monthIdx % 12, 1);
            return {
              name: d.toLocaleDateString(undefined, {
                month: 'long',
                ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' as const }),
              }),
              open: () => onStepCursor({ granularity: 'month', offset }),
            };
          },
    [custom, cursor, range.end, onStepCursor]
  );
  const openCategory = useCallback((id: string) => onOpenCategory(id), [onOpenCategory]);

  // Averages of money kept say nothing for a history with no income in it.
  const kept = cashFlow.some((p) => p.incomeMinor > 0) ? keptSummary(cashFlow, historyInProgress) : null;
  // The best month's figure as its bar reads it.
  const bestPoint = kept && cashFlow.find((p) => p.label === kept.best.label);
  const bestKept = bestPoint ? displayedKept(bestPoint) : 0;
  const money = (minor: number) => (minor < 0 ? '−' : '') + formatMoneyDisplay(roundedMinor(Math.abs(minor)));

  return (
    <>
      {kept && (
        <View style={{ marginBottom: 10 }}>
          <ReportTiles
            items={[
              {
                label: 'Kept a month',
                value: money(kept.avgKeptMinor),
                note: `average of ${kept.months} months`,
                lead: true,
              },
              {
                label: 'Best month',
                value: money(bestKept),
                note: kept.best.label,
                color: bestKept >= 0 ? theme.colors.incomeText : theme.colors.expenseText,
                lead: true,
              },
            ]}
          />
        </View>
      )}
      <Trends
        metric={metric}
        onMetric={onMetric}
        cashFlow={cashFlow}
        key={`trends:${cursorKey}`}
        periodName={periodName}
        spentMinor={spentMinor}
        trend={trend}
        baseline={baseline}
        inProgress={monthInProgress}
        netWorthTrend={netWorthTrend}
        monthLink={monthLink}
        projectedMinor={monthInProgress ? estimateMinor : null}
      />
      <Tracks
        key={`tracks:${cursorKey}`}
        rows={rows}
        catById={catById}
        inProgress={historyInProgress}
        onOpen={openCategory}
      />
    </>
  );
});
