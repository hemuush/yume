import { useState } from 'react';
import { SolidFade } from '@/components/SolidFade';
import { View, StyleSheet } from 'react-native';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyState } from '@/components/EmptyState';
import { REPORT_LIGHT } from '@/components/SoftLight';
import { TrendChart, MIN_TREND_POINTS } from './TrendChart';
import { CashFlowCard } from './CashFlowCard';
import { themedStyles } from '@/theme/themedStyles';
export type HistoryMetric = 'spend' | 'flow' | 'netWorth';
type Props = Omit<React.ComponentProps<typeof TrendChart>, 'fixedKind'> & {
  metric: HistoryMetric;
  /** The period shown is a month still going. */
  inProgress: boolean;
  onMetric: (metric: HistoryMetric) => void;
  cashFlow: React.ComponentProps<typeof CashFlowCard>['points'];
};
/** One selected metric owns the primary chart; period/privacy changes cannot leave an invalid metric active. */
export function ReportTrends({ cashFlow, metric, onMetric, inProgress, ...props }: Props) {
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
        subtitle="Charts need a few months of entries."
        lightHeight={REPORT_LIGHT}
      />
    );
  return (
    <View>
      {options.length > 1 && (
        <View style={s.switch}>
          <SegmentedControl
            options={options.map((o) => ({ label: o.label, value: o.key }))}
            value={selected}
            onChange={(m) => {
              setPicked(true);
              onMetric(m);
            }}
          />
        </View>
      )}
      <SolidFade key={selected} play={picked}>
        {selected === 'flow' ? (
          <CashFlowCard points={cashFlow} inProgress={inProgress} monthLink={props.monthLink} />
        ) : (
          <TrendChart {...props} fixedKind={selected === 'netWorth' ? 'netWorth' : 'spend'} />
        )}
      </SolidFade>
    </View>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    switch: { marginBottom: 6 },
  })
);
