import { useState } from 'react';
import { View, StyleSheet, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Path, Line, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { parseLocalIsoDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';
import type { MonthCurve } from './monthCurve';

const CHART_H = 118;
const PAD_X = 6;
const PAD_TOP = 18;
const PAD_BOTTOM = 6;

/** A smooth line through the points (Catmull-Rom as cubic Béziers), so the running total reads as one shape. */
function smoothPath(pts: [number, number][]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0][0]} ${pts[0][1]}`;
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

const shortDate = (iso: string) =>
  parseLocalIsoDate(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * Home's month line: what has gone out so far as a running total, a dashed even-pace line to what the month has to
 * spend, and (current month, from the 5th) a dotted forecast to month end. Today is the coral dot. A finger resting on
 * the chart shows that day: its date, what went out that day and the total so far.
 */
export function MonthLine({
  curve,
  spendableMinor,
  forecast,
}: {
  curve: MonthCurve;
  /** What the month has to spend in all (spent + still free after bills); null draws no pace line. */
  spendableMinor: number | null;
  /** Where spending is heading by month end (monthPace); current month only. */
  forecast: { projectedMinor: number; byLabel: string } | null;
}) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const { points, daysInMonth, current } = curve;
  const last = points.at(-1);
  const spentMinor = last?.totalMinor ?? 0;
  const top = Math.max(spentMinor, spendableMinor ?? 0, forecast?.projectedMinor ?? 0, 1) * 1.06;
  const plotW = Math.max(0, width - PAD_X * 2);
  const x = (day: number) => PAD_X + ((day - 1) / Math.max(1, daysInMonth - 1)) * plotW;
  const y = (minor: number) => PAD_TOP + (1 - minor / top) * (CHART_H - PAD_TOP - PAD_BOTTOM);
  const base = CHART_H - PAD_BOTTOM;

  const pts: [number, number][] = points.map((p) => [x(p.day), y(p.totalMinor)]);
  const line = smoothPath(pts);
  const area = pts.length > 1 ? `${line} L${pts.at(-1)![0]} ${base} L${pts[0][0]} ${base} Z` : '';
  const end = pts.at(-1);

  const pick = (e: GestureResponderEvent) => {
    if (plotW <= 0 || points.length === 0) return;
    const day = Math.round(((e.nativeEvent.locationX - PAD_X) / plotW) * (daysInMonth - 1)) + 1;
    const clamped = Math.min(points.length, Math.max(1, day));
    if (clamped !== picked) {
      if (picked === null) haptics.tap();
      setPicked(clamped);
    }
  };
  const pickedPoint = picked != null ? points[picked - 1] : null;

  const label = [
    `${formatMoney(spentMinor)} spent${current && last ? ` by ${shortDate(last.date)}` : ' this month'}`,
    forecast
      ? `likely about ${formatMoney(roundToHundred(forecast.projectedMinor))} by ${forecast.byLabel}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View
      style={styles.wrap}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Spending this month: ${label}`}
    >
      <View
        style={styles.chart}
        // A touch shows that day; a drag belongs to the page (scrolling) and the card (swiping to another month), so
        // the chart never claims a move and hands the touch over whenever they ask for it.
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => false}
        onResponderTerminationRequest={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
        onResponderRelease={() => setPicked(null)}
        onResponderTerminate={() => setPicked(null)}
        testID="month-line"
      >
        {width > 0 && (
          <Svg width={width} height={CHART_H}>
            <Defs>
              <LinearGradient id="monthFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={theme.colors.home.curveFill} />
                <Stop offset="1" stopColor={theme.colors.home.curveFill} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Line
              x1={PAD_X}
              y1={base}
              x2={width - PAD_X}
              y2={base}
              stroke={theme.colors.home.edge}
              strokeWidth={1}
            />
            {spendableMinor != null && spendableMinor > 0 && (
              <Line
                x1={x(1)}
                y1={y(0)}
                x2={x(daysInMonth)}
                y2={y(spendableMinor)}
                stroke={theme.colors.home.secondaryText}
                strokeOpacity={0.35}
                strokeWidth={1.2}
                strokeDasharray="3 5"
              />
            )}
            {area ? <Path d={area} fill="url(#monthFill)" /> : null}
            {line ? (
              <Path
                d={line}
                stroke={theme.colors.home.curve}
                strokeWidth={2.4}
                fill="none"
                strokeLinecap="round"
              />
            ) : null}
            {forecast && end && current && (
              <>
                <Line
                  x1={end[0]}
                  y1={end[1]}
                  x2={x(daysInMonth)}
                  y2={y(forecast.projectedMinor)}
                  stroke={theme.colors.home.curve}
                  strokeWidth={2}
                  strokeDasharray="2 6"
                  strokeLinecap="round"
                  strokeOpacity={0.75}
                />
                <Circle
                  cx={x(daysInMonth)}
                  cy={y(forecast.projectedMinor)}
                  r={3.5}
                  fill={theme.colors.home.background}
                  stroke={theme.colors.home.curve}
                  strokeWidth={2}
                />
              </>
            )}
            {pickedPoint && (
              <>
                <Line
                  x1={x(pickedPoint.day)}
                  y1={PAD_TOP - 8}
                  x2={x(pickedPoint.day)}
                  y2={base}
                  stroke={theme.colors.ink}
                  strokeOpacity={0.3}
                />
                <Circle
                  cx={x(pickedPoint.day)}
                  cy={y(pickedPoint.totalMinor)}
                  r={5.5}
                  fill={theme.colors.home.background}
                  stroke={theme.colors.home.curve}
                  strokeWidth={2.5}
                />
              </>
            )}
            {end && current && (
              <>
                <Circle cx={end[0]} cy={end[1]} r={12} fill={theme.colors.coral} fillOpacity={0.2} />
                <Circle cx={end[0]} cy={end[1]} r={5} fill={theme.colors.coral} />
              </>
            )}
          </Svg>
        )}
        {forecast && current && width > 0 && (
          <Text style={[styles.forecast, { right: PAD_X }]} numberOfLines={1}>
            ≈ {formatMoney(roundToHundred(forecast.projectedMinor))} by {forecast.byLabel}
          </Text>
        )}
        {pickedPoint && width > 0 && (
          <View
            pointerEvents="none"
            style={[styles.tip, { left: Math.min(Math.max(0, x(pickedPoint.day) - 70), width - 140) }]}
          >
            <Text style={styles.tipTitle}>
              {parseLocalIsoDate(pickedPoint.date).toLocaleDateString(undefined, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
            </Text>
            <Text style={styles.tipText}>{formatMoney(pickedPoint.dayMinor)} that day</Text>
            <Text style={[styles.tipText, styles.tipMuted]}>
              {formatMoney(pickedPoint.totalMinor)} so far
            </Text>
          </View>
        )}
      </View>
      <View style={styles.axis} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text style={styles.axisText}>{points[0] ? shortDate(points[0].date) : ''}</Text>
        {current && last && last.day > 3 && last.day < daysInMonth - 3 && width > 0 && (
          <Text style={[styles.axisText, styles.today, { left: x(last.day) - 24 }]}>Today</Text>
        )}
        <Text style={styles.axisText}>{daysInMonth}</Text>
      </View>
    </View>
  );
}

/** The forecast is an estimate: said to the nearest hundred rupees. */
function roundToHundred(minor: number): number {
  return Math.round(minor / 10000) * 10000;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: 10 },
    chart: { height: CHART_H, position: 'relative' },
    forecast: {
      position: 'absolute',
      top: 0,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      color: theme.colors.ink,
    },
    axis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: PAD_X, marginTop: 2 },
    axisText: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.home.secondaryText },
    today: {
      position: 'absolute',
      width: 48,
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      color: theme.colors.ink,
    },
    tip: {
      position: 'absolute',
      top: -6,
      width: 140,
      borderRadius: theme.radius.md,
      paddingHorizontal: 10,
      paddingVertical: 7,
      backgroundColor: theme.colors.ink,
    },
    tipTitle: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.onInk },
    tipText: {
      fontFamily: theme.font.body,
      fontSize: 11.5,
      color: theme.colors.onInk,
      fontVariant: ['tabular-nums'],
    },
    tipMuted: { opacity: 0.72 },
  })
);
