import { useRef, useState } from 'react';
import { View, Pressable, ScrollView, ScrollViewInstance, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { MAX_FONT_SCALE, Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import type { CashFlowPoint } from '@/db/reports';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { haptics } from '@/lib/haptics';
import Svg, { Line } from 'react-native-svg';
import { useDrawnValue } from '@/hooks/useDrawnValue';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { softTint } from '@/components/softTint';
import { MIN_TREND_POINTS } from './TrendChart';
import { cashFlowReadLine, displayedKept, keptSummary } from './reportsInsights';
import { styles } from './reports.styles';
import { useAccent } from '@/theme/AccentContext';
import { toLocalIsoDate } from '@/lib/date';

const BAR_MAX = 76;
/** The narrowest a month's column gets, and how wide a character of its figure runs, at the default text size. */
const COLUMN = 40;
const FIGURE_CHAR = 6.6;

/** A bar's figure in a few characters: "19.5k", "1.2L", "−2.6k". */
export function shortAmount(minor: number): string {
  const major = Math.abs(minor) / 100;
  const text =
    major >= 100_000
      ? `${+(major / 100_000).toFixed(1)}L`
      : major >= 1000
        ? `${+(major / 1000).toFixed(1)}k`
        : String(Math.round(major));
  return (minor < 0 ? '−' : '') + text;
}

/** Bars draw together once after app open and glide only when their figures change. */
function KeptBar({
  animKey,
  heightPx,
  below,
  dashed,
}: {
  animKey: string;
  heightPx: number;
  below: boolean;
  dashed: boolean;
}) {
  const height = useDrawnValue(animKey, heightPx);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: heightPx > 0 ? height.value / heightPx : 0 }],
  }));
  const color = below ? theme.colors.coral : theme.colors.slice.saved;
  return (
    <Animated.View
      style={[
        styles.keptBar,
        { height: heightPx, transformOrigin: below ? 'top' : 'bottom' },
        dashed ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: color } : { backgroundColor: color },
        animatedStyle,
      ]}
    />
  );
}

/**
 * History's cash flow: what was kept in each month, against the average of the finished ones (tap a month to read
 * what came in and went out). A running month is drawn dashed, at its month-end estimate when there is one. Left out
 * when there is no income to compare against.
 */
export function CashFlowCard({
  points,
  inProgress,
  monthLink,
  estimateMinor,
}: {
  points: CashFlowPoint[];
  /** The last month is still going: its bar is dashed and its figures read "so far". */
  inProgress: boolean;
  /** For the picked month (its index and the point count): the month it stands for and how to open it; null if it can't be. */
  monthLink?: (index: number, count: number) => { name: string; open: () => void } | null;
  /** The running month's estimated spending by its end. */
  estimateMinor?: number | null;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const chartScroll = useRef<ScrollViewInstance>(null);
  const { accent } = useAccent();
  const { fontScale } = useWindowDimensions();
  if (points.length < MIN_TREND_POINTS || !points.some((p) => p.recorded !== false && p.incomeMinor > 0))
    return null;

  const lastI = points.findLastIndex((p) => p.recorded !== false);
  const selI = sel != null && points[sel] && points[sel].recorded !== false ? sel : lastI;
  const summary = keptSummary(points, inProgress);
  // Keep the last recorded month in view even when the year ends in future slots.
  // Keep the original indices and point count for the month links.
  const columns = points.slice(0, lastI + 1);
  const currentMonth = toLocalIsoDate(new Date()).slice(0, 7);
  const isLive = (p: CashFlowPoint, i: number) =>
    p.month ? p.month === currentMonth : inProgress && i === lastI;
  const drawn = columns.map((p, i) => {
    if (p.recorded === false) return { value: 0, estimated: false };
    const estimated = isLive(p, i) && estimateMinor != null && p.incomeMinor > 0;
    return {
      value: estimated ? roundedMinor(p.incomeMinor - estimateMinor) : displayedKept(p),
      estimated,
    };
  });
  const average = summary ? roundedMinor(summary.avgKeptMinor) : null;
  const most = Math.max(0, ...drawn.map((d) => d.value), average ?? 0);
  const least = Math.max(0, ...drawn.map((d) => -d.value));
  const scale = BAR_MAX / Math.max(1, most + least);
  const above = most * scale;
  const below = least * scale;
  const narrow = columns.length > 12;
  const labelEvery = narrow ? 3 : 1;
  const figures = columns.map((p, i) =>
    p.recorded !== false && (!narrow || i === selI)
      ? (drawn[i].estimated ? '≈' : '') + shortAmount(drawn[i].value)
      : ''
  );
  // A figure is never cut or run into the next one: the columns widen for it, and the chart scrolls if it must.
  const textScale = Math.min(MAX_FONT_SCALE, Math.max(1, fontScale));
  const column = Math.max(COLUMN, Math.max(...figures.map((f) => f.length)) * FIGURE_CHAR + 4) * textScale;
  const link = monthLink ? monthLink(selI, points.length) : null;
  const pick = (i: number) => {
    if (i === selI) return;
    haptics.tap();
    setSel(i);
  };

  return (
    <View style={styles.trendBlock}>
      <View style={styles.trendCard}>
        <View style={styles.keptHead}>
          <Text style={styles.trendTitle} accessibilityRole="header">
            Kept each month
          </Text>
          {summary && (
            <Text style={styles.stripSub}>
              {'average '}
              <Text
                style={[
                  styles.keptAverage,
                  { color: summary.avgKeptMinor < 0 ? theme.colors.expenseText : theme.colors.incomeText },
                ]}
              >
                {formatMoneyDisplay(roundedMinor(summary.avgKeptMinor))}
              </Text>
              {`  ${summary.from} to ${summary.to}`}
            </Text>
          )}
        </View>
        <ScrollView
          ref={chartScroll}
          onContentSizeChange={() => {
            if (sel === null) chartScroll.current?.scrollToEnd({ animated: false });
          }}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.flowChart}
        >
          {columns.map((p, i) => {
            const on = i === selI;
            const live = isLive(p, i);
            const kept = displayedKept(p);
            const keptWord = kept < 0 ? 'overspent' : 'kept';
            const { value, estimated } = drawn[i];
            const figure = figures[i];
            const height = value === 0 ? 0 : Math.max(3, Math.abs(value) * scale);
            return (
              <Pressable
                key={i}
                disabled={p.recorded === false}
                onPress={() => pick(i)}
                style={withPressedTint(accent, [
                  styles.flowCol,
                  { minWidth: column, opacity: p.recorded === false ? 0.35 : 1 },
                  on && { backgroundColor: softTint(accent, 0.16) },
                ])}
                accessibilityRole="button"
                accessibilityLabel={
                  p.recorded === false
                    ? `${p.label}, outside recorded history or in the future`
                    : `${p.label}${live ? ' so far' : ''}, ${formatMoney(roundedMinor(p.incomeMinor))} in, ${formatMoney(roundedMinor(p.expenseMinor))} out, ${keptWord} ${formatMoney(roundedMinor(Math.abs(kept)))}${estimated ? `, on track to keep about ${formatMoney(value)}` : ''}`
                }
                accessibilityState={{ selected: on, disabled: p.recorded === false }}
              >
                <View style={[styles.keptAbove, { height: above + 18 }]}>
                  {value >= 0 && (
                    <>
                      <Text style={styles.keptFigure} numberOfLines={1}>
                        {figure}
                      </Text>
                      <KeptBar
                        animKey={`kept:${p.month ?? p.label}:${i}`}
                        heightPx={height}
                        below={false}
                        dashed={live}
                      />
                    </>
                  )}
                </View>
                <View style={styles.keptZero} />
                {below > 0 && (
                  <View style={[styles.keptBelow, { height: below + 18 }]}>
                    {value < 0 && (
                      <>
                        <KeptBar
                          animKey={`kept:${p.month ?? p.label}:${i}`}
                          heightPx={height}
                          below
                          dashed={live}
                        />
                        <Text
                          style={[styles.keptFigure, { color: theme.colors.expenseText }]}
                          numberOfLines={1}
                        >
                          {figure}
                        </Text>
                      </>
                    )}
                  </View>
                )}
                {average != null && average > 0 && (
                  <View
                    pointerEvents="none"
                    style={[styles.keptAverageLine, { top: 6 + above + 18 - average * scale }]}
                  >
                    <Svg width="100%" height={2}>
                      <Line
                        x1="0"
                        y1="1"
                        x2="100%"
                        y2="1"
                        stroke={theme.colors.ink}
                        strokeWidth={1}
                        strokeDasharray="3 4"
                      />
                    </Svg>
                  </View>
                )}
                <Text style={[styles.flowLabel, on && styles.flowLabelOn]} numberOfLines={1}>
                  {on || (lastI - i) % labelEvery === 0 ? p.label : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.trendReadTray}>
          <Text style={styles.trendRead}>
            {cashFlowReadLine(points[selI], isLive(points[selI], selI), summary?.usualRatePct ?? null)}
          </Text>
          {summary && (
            <Text style={styles.stripSub}>
              {summary.inBlack} of the last {summary.months} months ended with money left.
            </Text>
          )}
        </View>
        {link && (
          <Pressable
            onPress={link.open}
            hitSlop={8}
            style={withPressed(styles.trendLink)}
            accessibilityRole="link"
          >
            <Text style={styles.trendLinkText}>Open {link.name} in Reports ›</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
