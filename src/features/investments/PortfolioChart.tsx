import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useEffect, useState } from 'react';
import { Animated, View, StyleSheet, LayoutChangeEvent } from 'react-native';
import Svg, { Polyline, Circle, Line } from 'react-native-svg';
import { ChartTouch } from '@/features/reports/ChartTouch';
import { haptics } from '@/lib/haptics';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { daysBetween } from '@/lib/investment';
import { formatMaskableMoney } from '@/lib/money';
import { dayMonthYear } from '@/lib/dateLabels';
import type { SeriesPoint } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';

const HEIGHT = 104;
const PAD = 6;

/**
 * Worth against money put in, one point per value update. The gap between the lines is the gain. With
 * hidden amounts only the shape shows: no figures in the labels.
 */
export function PortfolioChart({
  points,
  currency,
  masked,
  color,
  controls,
  range,
}: {
  points: SeriesPoint[];
  currency: string;
  masked: boolean;
  color: string;
  /** Range chips, beside the key. They stay in place whatever the range has in it. */
  controls: React.ReactNode;
  /** The chosen stretch: a new one fades in. */
  range?: string;
}) {
  const stacked = useStacked();
  // The stretch the card opened on is simply there; every change after that fades, back to it included.
  const [opened] = useState(range);
  const [changed, setChanged] = useState(false);
  if (!changed && range !== opened) setChanged(true);
  return (
    <View>
      {points.length < 2 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.empty}>Nothing changed in this range.</Text>
        </View>
      ) : (
        <RangeFade key={range} first={!changed && range === opened}>
          <Lines points={points} currency={currency} masked={masked} color={color} />
        </RangeFade>
      )}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: color }]} />
          <Text style={styles.axisText}>Worth</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, styles.dashed]} />
          <Text style={styles.axisText}>Put in</Text>
        </View>
        <View style={[styles.controls, stacked && styles.controlsStacked]}>{controls}</View>
      </View>
    </View>
  );
}

function RangeFade({ first, children }: { first: boolean; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(first || reduce ? 1 : 0.15));
  useEffect(() => {
    if (reduce) {
      opacity.setValue(1);
      return;
    }
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: DURATIONS.grow,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduce]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

/** The two lines and the dates under them, read out as one picture. */
function Lines({
  points,
  currency,
  masked,
  color,
}: {
  points: SeriesPoint[];
  currency: string;
  masked: boolean;
  color: string;
}) {
  const [width, setWidth] = useState(0);
  // The update a finger is reading; none until the chart is touched.
  const [picked, setPicked] = useState<string | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const first = points[0].date;
  const span = Math.max(1, daysBetween(first, points[points.length - 1].date));
  const all = points.flatMap((p) => [p.valueMinor, p.putInMinor]);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const range = Math.max(1, hi - lo);
  const x = (date: string) =>
    PAD + (width > 2 * PAD ? ((width - 2 * PAD) * daysBetween(first, date)) / span : 0);
  const y = (v: number) => PAD + (HEIGHT - 2 * PAD) * (1 - (v - lo) / range);
  const line = (pick: (p: SeriesPoint) => number) =>
    points.map((p) => `${x(p.date).toFixed(1)},${y(pick(p)).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  // By date, not position: a new update or a moved window must not slide the readout to another one.
  const read = points.find((p) => p.date === picked) ?? null;
  const dot = read ?? last;
  const pickAt = (locationX: number) => {
    // A screen reader's activation carries no position.
    if (!Number.isFinite(locationX)) return;
    let next = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(x(points[i].date) - locationX) < Math.abs(x(points[next].date) - locationX)) next = i;
    if (points[next].date === picked) return;
    haptics.tap();
    setPicked(points[next].date);
  };
  const figure = (v: number) => formatMaskableMoney(v, { currency, masked });
  const label = `Worth ${formatMaskableMoney(last.valueMinor, { currency, masked })}, put in ${formatMaskableMoney(last.putInMinor, { currency, masked })}, from ${dayMonthYear(first)} to ${dayMonthYear(last.date)}`;
  return (
    <View
      onLayout={onLayout}
      style={styles.chart}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      {width > 0 && (
        <ChartTouch onPick={pickAt} accessible={false} focusable={false} testID="portfolio-touch">
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            <Line
              x1={PAD}
              x2={width - PAD}
              y1={HEIGHT - PAD}
              y2={HEIGHT - PAD}
              stroke={theme.colors.borderSoft}
              strokeWidth={1}
            />
            <Polyline
              points={line((p) => p.putInMinor)}
              fill="none"
              stroke={theme.colors.textSecondary}
              strokeWidth={1}
              strokeDasharray="2 5"
            />
            <Polyline
              points={line((p) => p.valueMinor)}
              fill="none"
              stroke={color}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {read && (
              <Line
                x1={x(read.date)}
                x2={x(read.date)}
                y1={PAD}
                y2={HEIGHT - PAD}
                stroke={theme.colors.borderSoft}
                strokeWidth={1}
              />
            )}
            <Circle
              cx={x(dot.date)}
              cy={y(dot.valueMinor)}
              r={6}
              fill={theme.colors.coral}
              stroke={theme.colors.surface}
              strokeWidth={2}
            />
          </Svg>
        </ChartTouch>
      )}
      {read ? (
        <View style={styles.axis}>
          <Text style={styles.axisText}>{dayMonthYear(read.date)}</Text>
          {!masked && (
            <Text style={[styles.axisText, styles.readFigures]}>
              {`Worth ${figure(read.valueMinor)} · put in ${figure(read.putInMinor)}`}
            </Text>
          )}
        </View>
      ) : (
        <View style={styles.axis}>
          <Text style={styles.axisText}>{dayMonthYear(first)}</Text>
          <Text style={styles.axisText}>{dayMonthYear(last.date)}</Text>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // As tall as the chart and its dates.
    emptyBox: { minHeight: HEIGHT + 20, justifyContent: 'center', paddingHorizontal: PAD },
    empty: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textMuted },
    chart: { minHeight: HEIGHT },
    axis: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      marginTop: 4,
      columnGap: 8,
    },
    readFigures: { color: theme.colors.textPrimary },
    axisText: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    legend: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 10,
      rowGap: 6,
      marginTop: 8,
    },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    controls: { marginStart: 'auto' },
    controlsStacked: { width: '100%' },
    swatch: { width: 14, height: 2, borderRadius: 1 },
    dashed: { height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.textSecondary },
  })
);
