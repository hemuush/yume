import { useState } from 'react';
import { SolidFade } from '@/components/SolidFade';
import { View } from 'react-native';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyState } from '@/components/EmptyState';
import { ReportTop } from './ReportTop';
import type { TopCard } from './reportTops';
import { TrendChart, MIN_TREND_POINTS } from './TrendChart';
import { CashFlowCard } from './CashFlowCard';
export type HistoryMetric = 'spend' | 'flow' | 'netWorth';
type Props = Omit<React.ComponentProps<typeof TrendChart>, 'fixedKind'> & {
  metric: HistoryMetric;
  onMetric: (metric: HistoryMetric) => void;
  cashFlow: React.ComponentProps<typeof CashFlowCard>['points'];
  /** The figures the chosen chart is read against. */
  topOf: (metric: HistoryMetric) => TopCard;
};
/** One selected metric owns the primary chart; period/privacy changes cannot leave an invalid metric active. */
export function ReportTrends({ cashFlow, metric, onMetric, topOf, ...props }: Props) {
  // Play the chart fade when a metric is picked. The Reports tab handles its own entrance.
  const [picked, setPicked] = useState(false);
  const options = (
    [
      {
        key: 'spend',
        label: 'Spending',
        available:
          props.trend.length >= MIN_TREND_POINTS &&
          props.trend.some((p) => p.recorded !== false && p.totalMinor !== 0),
      },
      {
        key: 'flow',
        label: 'Cash flow',
        available:
          cashFlow.length >= MIN_TREND_POINTS &&
          cashFlow.some((p) => p.recorded !== false && p.incomeMinor > 0),
      },
      {
        key: 'netWorth',
        label: 'Net worth',
        available:
          props.netWorthTrend.length >= MIN_TREND_POINTS &&
          props.netWorthTrend.some((p) => p.recorded !== false),
      },
    ] as const
  ).filter((o) => o.available);
  const selected = options.find((o) => o.key === metric)?.key ?? options[0]?.key;
  if (!selected)
    return (
      <EmptyState
        scene="chart"
        title="Not enough history yet"
        subtitle="Charts appear when enough recorded history is available."
      />
    );
  return (
    <View>
      {options.length > 1 && (
        <SegmentedControl
          options={options.map((o) => ({ label: o.label, value: o.key }))}
          value={selected}
          onChange={(m) => {
            setPicked(true);
            onMetric(m);
          }}
          ledgerStyle
        />
      )}
      <SolidFade key={selected} play={picked}>
        <ReportTop {...topOf(selected)}>
          {selected === 'flow' ? (
            <CashFlowCard
              points={cashFlow}
              inProgress={!!props.inProgress}
              monthLink={props.monthLink}
              estimateMinor={props.projectedMinor}
            />
          ) : (
            <TrendChart
              key={selected}
              {...props}
              fixedKind={selected === 'netWorth' ? 'netWorth' : 'spend'}
            />
          )}
        </ReportTop>
      </SolidFade>
    </View>
  );
}
