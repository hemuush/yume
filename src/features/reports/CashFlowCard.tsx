import { useRef, useState } from 'react';
import { View, Pressable, ScrollView, useWindowDimensions, ScrollViewInstance } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import type { CashFlowPoint } from '@/db/reports';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { haptics } from '@/lib/haptics';
import { CountUpAmount } from '@/components/CountUpAmount';
import { useDrawnValue } from '@/hooks/useDrawnValue';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { AccentRule } from '@/components/AccentRule';
import { REPORT_LIGHT, SoftLight } from '@/components/SoftLight';
import { MIN_TREND_POINTS } from './TrendChart';
import { cashFlowReadLine, displayedKept, keptSummary } from './reportsInsights';
import { styles } from './reports.styles';
import { useAccent } from '@/theme/AccentContext';
import { toLocalIsoDate } from '@/lib/date';

const BAR_MAX = 100;
/** From this system font scale the summary strip stacks, so each figure keeps a full row. */
const STACK_STRIP_AT = 1.3;

/** Shown at its height at once; glides only when its figure changes. */
function FlowBar({
  animKey,
  heightPx,
  color,
  narrow,
  live,
}: {
  animKey: string;
  heightPx: number;
  color: string;
  narrow: boolean;
  live: boolean;
}) {
  const height = useDrawnValue(animKey, heightPx);
  // Slides up out of the clipped plot, so the top stays round at every height.
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: BAR_MAX - height.value }] }));
  return (
    <Animated.View
      style={[
        styles.flowBar,
        narrow && { width: 6 },
        { backgroundColor: color, height: BAR_MAX },
        animatedStyle,
        live && styles.flowBarLive,
      ]}
    />
  );
}

/**
 * Trends: income beside spending for each month, what was kept under each bar (tap one to read it) and a
 * summary of the finished months. Left out when there is no income to compare against.
 */
export function CashFlowCard({
  points,
  inProgress,
  monthLink,
}: {
  points: CashFlowPoint[];
  /** The last month is still going: its spending bar is dashed and its figures read "so far". */
  inProgress: boolean;
  /** For the picked month (its index and the point count): the month it stands for and how to open it; null if it can't be. */
  monthLink?: (index: number, count: number) => { name: string; open: () => void } | null;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const chartScroll = useRef<ScrollViewInstance>(null);
  const { width, fontScale } = useWindowDimensions();
  const { accent } = useAccent();
  if (points.length < MIN_TREND_POINTS || !points.some((p) => p.recorded !== false && p.incomeMinor > 0))
    return null;

  const lastI = points.findLastIndex((p) => p.recorded !== false);
  const selI = sel != null && points[sel] && points[sel].recorded !== false ? sel : lastI;
  const max = Math.max(
    1,
    ...points.map((p) => (p.recorded === false ? 0 : Math.max(p.incomeMinor, p.expenseMinor)))
  );
  const summary = keptSummary(points, inProgress);
  // Keep the last recorded month in view even when the year ends in future slots.
  // Keep the original indices and point count for the month links.
  const columns = points.slice(0, lastI + 1);
  const currentMonth = toLocalIsoDate(new Date()).slice(0, 7);
  const narrow = columns.length > 12;
  const labelEvery = narrow ? 3 : 1;
  const stacked = width < 360 || fontScale >= STACK_STRIP_AT;
  const cell = stacked ? [styles.stripCell, styles.stripFull] : styles.stripCell;
  const divided = stacked && styles.stripCellStacked;
  const link = monthLink ? monthLink(selI, points.length) : null;
  const height = (v: number) => (v > 0 ? Math.max(3, (v / max) * BAR_MAX) : 0);
  const selKept = displayedKept(points[selI]);
  const selLive = points[selI].month ? points[selI].month === currentMonth : inProgress && selI === lastI;
  const pick = (i: number) => {
    if (i === selI) return;
    haptics.tap();
    setSel(i);
  };

  return (
    <View style={styles.trendBlock}>
      <View style={styles.trendReadTray}>
        <SoftLight height={REPORT_LIGHT} />
        <Text style={styles.trendLabel}>
          {selKept < 0 ? 'Shortfall' : 'Kept'} · {points[selI].label}
          {selLive ? ' so far' : ''}
        </Text>
        <Text
          style={[
            styles.trendFigure,
            { color: selKept < 0 ? theme.colors.expenseText : theme.colors.incomeText },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatMoneyDisplay(roundedMinor(Math.abs(selKept)))}
        </Text>
      </View>
      <View style={styles.trendCard}>
        <View>
          <Text style={styles.trendTitle} accessibilityRole="header">
            Money in and out
          </Text>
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
            const live = p.month ? p.month === currentMonth : inProgress && i === lastI;
            const kept = displayedKept(p);
            const keptWord = kept < 0 ? 'overspent' : 'kept';
            return (
              <Pressable
                key={i}
                disabled={p.recorded === false}
                onPress={() => pick(i)}
                style={withPressedTint(accent, [
                  styles.flowCol,
                  {
                    minWidth: Math.max(44, Math.ceil(26 * fontScale)),
                    opacity: p.recorded === false ? 0.35 : 1,
                  },
                ])}
                accessibilityRole="button"
                accessibilityLabel={
                  p.recorded === false
                    ? `${p.label}, outside recorded history or in the future`
                    : `${p.label}${live ? ' so far' : ''}, ${formatMoney(roundedMinor(p.incomeMinor))} in, ${formatMoney(roundedMinor(p.expenseMinor))} out, ${keptWord} ${formatMoney(roundedMinor(Math.abs(kept)))}`
                }
                accessibilityState={{ selected: on, disabled: p.recorded === false }}
              >
                <View style={styles.flowBars}>
                  <FlowBar
                    animKey={`flow:${p.month ?? p.label}:${i}:in`}
                    heightPx={p.recorded === false ? 0 : height(p.incomeMinor)}
                    color={theme.colors.incomeText}
                    narrow={narrow}
                    live={live}
                  />
                  <FlowBar
                    animKey={`flow:${p.month ?? p.label}:${i}:out`}
                    heightPx={p.recorded === false ? 0 : height(p.expenseMinor)}
                    color={theme.colors.data}
                    narrow={narrow}
                    live={live}
                  />
                </View>
                <Text style={[styles.flowLabel, on && styles.flowLabelOn]} numberOfLines={1}>
                  {on || (lastI - i) % labelEvery === 0 ? p.label : ''}
                </Text>
                <AccentRule style={!on && { opacity: 0 }} />
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.flowLegend}>
          <View style={styles.flowLegendItem}>
            <View style={[styles.flowLegendDot, { backgroundColor: theme.colors.incomeText }]} />
            <Text style={styles.flowLegendText}>In</Text>
          </View>
          <View style={styles.flowLegendItem}>
            <View style={[styles.flowLegendDot, { backgroundColor: theme.colors.data }]} />
            <Text style={styles.flowLegendText}>Out</Text>
          </View>
        </View>
        <View style={[styles.stripInCard, stacked && styles.stripCardStack]}>
          {[
            { label: 'Income', value: points[selI].incomeMinor },
            { label: 'Spent', value: points[selI].expenseMinor },
            // "Kept", as on Overview: one word, so the three figures share a baseline instead of the third dropping under a two-line label.
            { label: 'Kept', value: displayedKept(points[selI]) },
          ].map((item) => (
            <View key={item.label} style={[cell, item.label !== 'Income' && divided]}>
              <Text style={styles.stripLabel}>{item.label}</Text>
              <Text
                style={[
                  styles.stripValue,
                  item.label === 'Income' && { color: theme.colors.incomeText },
                  item.label === 'Kept' && {
                    color: item.value < 0 ? theme.colors.expenseText : theme.colors.incomeText,
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {formatMoneyDisplay(roundedMinor(item.value))}
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.trendRead}>{cashFlowReadLine(points[selI], selLive)}</Text>
        {link && (
          <Pressable
            onPress={link.open}
            hitSlop={8}
            style={withPressed(styles.trendLink)}
            accessibilityRole="link"
          >
            <Text style={styles.trendLinkText}>Open {link.name} ›</Text>
          </Pressable>
        )}
      </View>
      {summary && (
        <View style={styles.finished}>
          <Text style={styles.trendTitle} accessibilityRole="header">
            Finished months
          </Text>
          <View style={[styles.stripCard, stacked && styles.stripCardStack]}>
            <View style={cell}>
              <Text style={styles.stripLabel}>Avg kept</Text>
              <CountUpAmount
                minor={roundedMinor(summary.avgKeptMinor)}
                style={[
                  styles.stripValue,
                  { color: summary.avgKeptMinor < 0 ? theme.colors.expenseText : theme.colors.incomeText },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              />
              <Text style={styles.stripSub}>a month</Text>
            </View>
            <View style={[cell, divided]}>
              <Text style={styles.stripLabel}>Best month</Text>
              <CountUpAmount
                minor={roundedMinor(summary.best.keptMinor)}
                style={styles.stripValue}
                numberOfLines={1}
                adjustsFontSizeToFit
              />
              <Text style={styles.stripSub}>
                {summary.best.label}
                {summary.best.ratePct != null && summary.best.keptMinor >= 0
                  ? `, ${summary.best.ratePct}% kept`
                  : ''}
              </Text>
            </View>
            <View style={[cell, divided]}>
              <Text style={styles.stripLabel}>Months kept</Text>
              <Text style={styles.stripValue} numberOfLines={1}>
                {summary.inBlack} of {summary.months}
              </Text>
              <Text style={styles.stripSub}>finished months</Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
