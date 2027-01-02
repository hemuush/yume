import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import ReanimatedAnimated from 'react-native-reanimated';
import { tile } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { FIGURE_LABEL, LINK } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import type { PeriodComparison } from '@/db/reports';
import { categoryChanges } from '@/features/reports/whatChanged';
import { patternFacts, recurringVsDiscretionary } from '@/features/reports/reportsInsights';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { chartColor } from '@/lib/categoryTone';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { SpendBarChart } from './SpendBarChart';
import type { SpendBar } from './spendChart';
import { usePeriodSlide } from './usePeriodSlide';

/** How many categories "What changed" names: the biggest moves, either way. */
const CHANGED_ROWS = 3;

/**
 * Activity's Insights sheet: only what the screen behind it does not already show. Activity has the period's spend,
 * its change and the days; this has how much of the money that came in was kept, which categories moved against the
 * period before, how much went to fixed bills, and in a month its weeks and its rhythm. Open full report goes to
 * Reports for the same dates. They enter together on a period step.
 */
export function ActivityInsights({
  periodKey,
  direction,
  viewScope,
  fromDate,
  toDate,
  today,
  expenseMinor,
  incomeMinor,
  comparison,
  compareLabel,
  daily,
  bars,
  onPressDay,
  selectedKey,
  narrowedTo = null,
  hideAmounts,
  onOpenReport,
}: {
  periodKey: string;
  direction: -1 | 0 | 1;
  viewScope: 'week' | 'month';
  fromDate: string;
  toDate: string;
  /** YYYY-MM-DD. */
  today: string;
  expenseMinor: number;
  incomeMinor: number;
  /** The period against the one before, with amounts already kept private; null while unsettled. */
  comparison: PeriodComparison | null;
  /** What the period is compared with: "last week", "same days last month"… */
  compareLabel: string;
  daily: ReadonlyMap<string, number>;
  /** A month's weeks as bars (a week has its own days on Activity, so it passes none). */
  bars: SpendBar[];
  onPressDay: (key: string) => void;
  selectedKey: string | null;
  /** The category (or "3 categories") the list is filtered to: the figures here are for all spending, so they step aside. */
  narrowedTo?: string | null;
  hideAmounts: boolean;
  onOpenReport: () => void;
}) {
  const slideStyle = usePeriodSlide(periodKey, direction);
  const month = viewScope === 'month';
  const narrowed = !!narrowedTo;
  const unit = month ? 'month' : 'week';

  const changes = useMemo(
    () =>
      comparison && !narrowed
        ? categoryChanges(comparison.current.categoryBreakdown, comparison.previous.categoryBreakdown)
            .filter((c) => c.diffMinor !== 0)
            .slice(0, CHANGED_ROWS)
        : [],
    [comparison, narrowed]
  );
  // A few sums over the period's categories: cheap enough to work out on each draw.
  const fixed = (() => {
    if (!comparison || narrowed) return null;
    const { recurringMinor, discretionaryMinor } = recurringVsDiscretionary(
      comparison.current.categoryBreakdown
    );
    const total = recurringMinor + discretionaryMinor;
    return recurringMinor > 0 && total > 0
      ? { recurringMinor, discretionaryMinor, percent: Math.round((recurringMinor / total) * 100) }
      : null;
  })();
  const rhythm = useMemo(() => {
    if (!month || narrowed || !fromDate) return null;
    const points = [...daily].map(([date, totalMinor]) => ({ date, totalMinor }));
    return patternFacts(points, { start: fromDate, end: toDate }, today)[0] ?? null;
  }, [month, narrowed, daily, fromDate, toDate, today]);

  // Money in less spending is what went to savings, so neither shows while amounts are hidden.
  const showMoney = !hideAmounts && !narrowed && incomeMinor > 0;
  const left = incomeMinor - expenseMinor;
  const keptPercent = incomeMinor > 0 ? Math.round((Math.max(0, left) / incomeMinor) * 100) : 0;
  const spentShare = incomeMinor > 0 ? Math.min(1, Math.max(0, expenseMinor) / incomeMinor) : 0;
  const elapsed = bars.filter((bar) => !bar.state);
  const weekAverage =
    elapsed.length > 1
      ? Math.round(elapsed.reduce((sum, bar) => sum + bar.totalMinor, 0) / elapsed.length)
      : null;
  const nothing = !showMoney && !(month && bars.length > 0) && changes.length === 0 && !fixed && !rhythm;

  return (
    <ReanimatedAnimated.View style={[styles.wrap, slideStyle]}>
      {showMoney && (
        <View style={styles.panel}>
          <Text style={styles.kicker}>Of the money that came in</Text>
          <Text style={styles.big}>
            {left >= 0 ? `You kept ${keptPercent}%` : 'You spent more than came in'}
          </Text>
          <View
            style={styles.shareBar}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={[styles.sharePart, { flex: spentShare, backgroundColor: theme.colors.data }]} />
            {spentShare < 1 && (
              <View
                style={[
                  styles.sharePart,
                  { flex: 1 - spentShare, backgroundColor: theme.colors.slice.saved },
                ]}
              />
            )}
          </View>
          <FigureFacts
            style={styles.facts}
            facts={[
              { label: 'Money in', value: formatMoney(incomeMinor), color: theme.colors.incomeText },
              { label: 'Spent', value: formatMoney(expenseMinor) },
              {
                label: 'Left',
                value: `${left > 0 ? '+' : left < 0 ? '−' : ''}${formatMoney(Math.abs(left))}`,
                color: left > 0 ? theme.colors.incomeText : left < 0 ? theme.colors.expenseText : undefined,
              },
            ]}
          />
        </View>
      )}

      {month && bars.length > 0 && (
        <>
          <Text style={styles.heading}>By week</Text>
          <View style={styles.panel}>
            <SpendBarChart
              bars={bars}
              onPressDay={onPressDay}
              selectedKey={selectedKey}
              averageMinor={narrowed ? null : weekAverage}
            />
          </View>
        </>
      )}

      {changes.length > 0 && (
        <>
          <Text style={styles.heading}>What changed from {compareLabel}</Text>
          <View style={[styles.panel, styles.list]}>
            {changes.map((c, i) => {
              const more = c.diffMinor > 0;
              return (
                <View key={c.categoryId} style={[styles.row, i > 0 && styles.rowRule]}>
                  <View style={[styles.dot, { backgroundColor: chartColor(c.color) }]} />
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={styles.rowSub}>
                      {formatMoney(c.nowMinor)} this {unit}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.change,
                      { color: more ? theme.colors.expenseText : theme.colors.incomeText },
                    ]}
                  >
                    {formatMoney(Math.abs(c.diffMinor))} {more ? 'more' : 'less'}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}

      {(fixed || rhythm) && (
        <View style={styles.pair}>
          {fixed && (
            <View style={[styles.panel, styles.half]}>
              <Text style={styles.smallKicker}>Went to fixed bills</Text>
              <Text style={styles.medium}>{fixed.percent}%</Text>
              <Text style={styles.note}>
                {formatMoney(fixed.recurringMinor)} on rent, EMI, insurance and subscriptions.{' '}
                {formatMoney(fixed.discretionaryMinor)} was flexible.
              </Text>
            </View>
          )}
          {rhythm && (
            <View style={[styles.panel, styles.half]}>
              <Text style={styles.smallKicker}>{rhythm.kicker}</Text>
              <Text style={styles.medium}>{rhythm.big}</Text>
              {!!rhythm.detail && <Text style={styles.note}>{rhythm.detail}</Text>}
            </View>
          )}
        </View>
      )}

      {nothing && <Text style={styles.empty}>Nothing more to add for this {unit} yet.</Text>}

      <Pressable
        onPress={() => {
          haptics.tap();
          onOpenReport();
        }}
        style={withPressed(styles.report)}
        accessibilityRole="button"
        accessibilityHint={`Reports for this ${unit}: categories and history`}
      >
        <Text style={styles.reportText}>Open full report</Text>
        <Feather name="chevron-right" size={16} color={theme.colors.link} />
      </Pressable>
    </ReanimatedAnimated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { paddingBottom: 6 },
    panel: { ...tile(), paddingTop: 12, paddingBottom: 14 },
    list: { paddingTop: 2, paddingBottom: 2 },
    kicker: { ...FIGURE_LABEL, textAlign: 'left' },
    smallKicker: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    big: {
      fontFamily: theme.font.body,
      fontSize: 24,
      lineHeight: 31,
      letterSpacing: -0.4,
      color: theme.colors.textPrimary,
    },
    medium: {
      fontFamily: theme.font.body,
      fontSize: 20,
      lineHeight: 27,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    note: {
      marginTop: 2,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    shareBar: { flexDirection: 'row', gap: 3, height: 8, marginTop: 10 },
    sharePart: { minWidth: 8, borderRadius: 4 },
    facts: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.colors.divider },
    heading: {
      marginTop: 18,
      marginBottom: 8,
      marginLeft: 2,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    row: { flexDirection: 'row', alignItems: 'center', columnGap: 12, minHeight: 52, paddingVertical: 8 },
    rowRule: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    dot: { width: 10, height: 10, borderRadius: 5 },
    rowText: { flex: 1, minWidth: 0 },
    rowTitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    rowSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    change: { fontFamily: theme.font.bodyBold, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
    pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
    half: { flexGrow: 1, flexBasis: 150 },
    empty: {
      marginTop: 12,
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textSecondary,
    },
    report: {
      marginTop: 16,
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.primaryTint,
    },
    reportText: { ...LINK, fontFamily: theme.font.bodyMedium, fontSize: 15 },
  })
);
