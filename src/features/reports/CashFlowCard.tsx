import { useRef, useState } from 'react';
import { View, Pressable, ScrollView, useWindowDimensions, ScrollViewInstance } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import type { CashFlowPoint } from '@/db/reports';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { haptics } from '@/lib/haptics';
import { Capsule } from '@/components/Capsule';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { AccentDot } from '@/components/AccentDot';
import { REPORT_LIGHT, SoftLight } from '@/components/SoftLight';
import { MIN_TREND_POINTS } from './TrendChart';
import { cashFlowReadLine, displayedKept, keptSummary } from './reportsInsights';
import { styles } from './reports.styles';
import { useAccent } from '@/theme/AccentContext';
import { toLocalIsoDate } from '@/lib/date';

const BAR_MAX = 100;

const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));
const keptColor = (minor: number) => (minor < 0 ? theme.colors.expenseText : theme.colors.incomeText);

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
  const { fontScale } = useWindowDimensions();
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
  const link = monthLink ? monthLink(selI, points.length) : null;
  const selKept = displayedKept(points[selI]);
  const selLive = points[selI].month ? points[selI].month === currentMonth : inProgress && selI === lastI;
  const pick = (i: number) => {
    if (i === selI) return;
    haptics.tap();
    setSel(i);
  };

  return (
    <View style={styles.trendBlock}>
      <View style={styles.trendCard}>
        <View style={styles.trendReadTray}>
          <SoftLight height={REPORT_LIGHT} />
          <Text style={styles.trendLabel}>{selKept < 0 ? 'Shortfall' : 'Kept'}</Text>
          <Text
            style={[styles.trendFigure, { color: keptColor(selKept) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {money(Math.abs(selKept))}
          </Text>
          <Text style={styles.trendRead}>{cashFlowReadLine(points[selI], selLive)}</Text>
        </View>
        <View style={styles.trendTile}>
          <View style={styles.flowHead}>
            <Text style={styles.flowTitle} accessibilityRole="header">
              Money in and out
            </Text>
            <View style={styles.flowLegend}>
              {[
                { name: 'In', color: theme.colors.incomeText },
                { name: 'Out', color: theme.colors.data },
              ].map((key) => (
                <View key={key.name} style={styles.trendKey}>
                  <View style={[styles.flowDot, { backgroundColor: key.color }]} />
                  <Text style={styles.trendKeyText}>{key.name}</Text>
                </View>
              ))}
            </View>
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
                    {[
                      { side: 'in', minor: p.incomeMinor, color: theme.colors.incomeText },
                      { side: 'out', minor: p.expenseMinor, color: undefined },
                    ].map((bar) => (
                      <Capsule
                        key={bar.side}
                        share={p.recorded === false ? 0 : Math.max(0, bar.minor) / max}
                        height={BAR_MAX}
                        width={narrow ? 6 : 10}
                        color={bar.color}
                      />
                    ))}
                  </View>
                  <Text style={[styles.flowLabel, on && styles.flowLabelOn]} numberOfLines={1}>
                    {on || (lastI - i) % labelEvery === 0 ? p.label : ''}
                  </Text>
                  <AccentDot style={!on && { opacity: 0 }} />
                </Pressable>
              );
            })}
          </ScrollView>
          <FigureFacts
            style={styles.flowFacts}
            facts={[
              {
                label: 'Income',
                value: money(points[selI].incomeMinor),
                color: theme.colors.incomeText,
              },
              { label: 'Spent', value: money(points[selI].expenseMinor) },
              // "Kept", as on Overview: one word, so the three figures share a baseline.
              { label: 'Kept', value: money(selKept), color: keptColor(selKept) },
            ]}
          />
        </View>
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
          <FigureFacts
            style={styles.finishedFacts}
            facts={[
              {
                label: 'Avg kept',
                value: money(summary.avgKeptMinor),
                color: keptColor(summary.avgKeptMinor),
                sub: 'a month',
              },
              {
                label: 'Best month',
                value: money(summary.best.keptMinor),
                sub: `${summary.best.label}${
                  summary.best.ratePct != null && summary.best.keptMinor >= 0
                    ? `, ${summary.best.ratePct}% kept`
                    : ''
                }`,
              },
              {
                label: 'Months kept',
                value: `${summary.inBlack} of ${summary.months}`,
                sub: 'finished months',
              },
            ]}
          />
        </View>
      )}
    </View>
  );
}
