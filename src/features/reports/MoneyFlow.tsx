import { useStacked } from '@/hooks/useStacked';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import { GrowFill } from '@/components/GrowFill';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { AccentRule } from '@/components/AccentRule';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SoftLight } from '@/components/SoftLight';
import { EYEBROW, FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { SolidFade } from '@/components/SolidFade';

import type { PeriodComparison } from '@/db/reports';
import { formatMoneyDisplay as money } from '@/lib/money';
import { coveredPct, moneyFlow } from './flowModel';
import { roundedMinor } from '@/lib/round';

/** The headline figure is large already; grown further it would break in the middle of the number. */
const HEADLINE_FONT_SCALE = 1.2;

const charts = ['Pace', 'Calendar', 'Money flow'] as const;
export type OverviewChart = (typeof charts)[number];
export type FlowDestination = 'cats' | 'income' | 'allCategories';
export const MoneyFlow = memo(function MoneyFlow({
  current,
  previous,
  inProgress,
  periodName,
  comparedTo,
  sameDays,
  below,
  onJump,
  onOpen,
  calendar,
  preferredChart,
  onChart,
  timeline,
  iconOf,
  children,
}: {
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  inProgress: boolean;
  periodName: string;
  /** What the period before is called, for the figures it came to. */
  comparedTo: string;
  /** Both periods counted to the same day. */
  sameDays: boolean;
  /** Shown between the summary and the charts. */
  below?: ReactNode;
  onJump: (target: FlowDestination) => void;
  onOpen: (id: string) => void;
  calendar?: ReactNode;
  preferredChart: OverviewChart;
  onChart: (chart: OverviewChart) => void;
  timeline?: ReactNode;
  /** A category's icon, for its row in the money flow. */
  iconOf?: (id: string) => string | undefined;
  children: ReactNode;
}) {
  const model = useMemo(() => moneyFlow(current, previous), [current, previous]);
  const { income, spent, kept, gap, refunds, total, branches, delta, driver, excess } = model;
  const [picked, setPicked] = useState<string | null>(null);
  const [changedChart, setChangedChart] = useState(false);
  const [compare, setCompare] = useState(false);
  const [sum, setSum] = useState(false);
  const active =
    branches.find((b) => b.key === picked) ??
    (!inProgress ? driver : null) ??
    branches.find((b) => b.id) ??
    branches[0];
  const colors = theme.colors;
  const diff = active ? active.amount - active.prior : 0;
  const change = (n: number) => (n === 0 ? 'Unchanged' : money(Math.abs(n)) + (n > 0 ? ' more' : ' less'));
  const showDelta = !inProgress && active?.key !== 'unassigned' && active?.key !== 'rest';
  const cardCopy =
    active?.key === 'kept'
      ? 'Includes money moved to savings.'
      : active?.key === 'rest'
        ? 'Includes all smaller categories.'
        : active?.key === 'unassigned'
          ? 'Spending without a matching category.'
          : inProgress
            ? money(active?.prior ?? 0) + (sameDays ? ` ${comparedTo}.` : ' last full period.')
            : active &&
                diff !== 0 &&
                delta !== 0 &&
                diff / delta > 0 &&
                diff / delta <= 1 &&
                Math.round((diff / delta) * 100) > 0
              ? Math.round((diff / delta) * 100) +
                '% of the ' +
                (delta > 0 ? 'rise' : 'drop') +
                ' in spending.'
              : 'Previous period · ' + money(active?.prior ?? 0);
  const stacked = useStacked();
  const detailLink = active?.id ? 'View entries' : 'View categories';
  const available = charts.filter((label) =>
    label === 'Pace' ? !!timeline : label === 'Calendar' ? !!calendar : total > 0
  );
  const chart = available.includes(preferredChart)
    ? preferredChart
    : timeline
      ? 'Pace'
      : total > 0
        ? 'Money flow'
        : 'Calendar';
  const outcomeColor = gap ? colors.expenseText : kept ? colors.incomeText : colors.textPrimary;
  return (
    <View>
      <View style={s.statement}>
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel={`${gap ? 'Shortfall' : 'Kept'}, ${money(gap || kept)}. How it adds up`}
          onPress={() => setSum(true)}
        >
          <SoftLight />
          <Text style={s.eyebrow}>
            {gap ? 'Shortfall' : 'Kept'} · {periodName}
            {inProgress ? ' so far' : ''}
          </Text>
          <Amount
            minor={gap || kept}
            style={[s.amount, { color: outcomeColor }]}
            maxFontSizeMultiplier={HEADLINE_FONT_SCALE}
            adjustsFontSizeToFit
            numberOfLines={1}
          />
          {income > 0 && (
            <Text style={s.under}>
              {gap
                ? 'Income covered ' + coveredPct(income, spent) + '% of spending'
                : 100 - Math.round((spent / income) * 100) + '% of income kept, including savings'}
            </Text>
          )}
          <Text style={s.adds}>How it adds up ›</Text>
        </ScaleButton>
        <View style={[s.metrics, stacked && { flexDirection: 'column' }]}>
          {(['Income', 'Spent'] as const).map((label) => {
            const incoming = label === 'Income';
            const value = incoming ? income : spent;
            const before = roundedMinor(incoming ? previous.incomeMinor : previous.expenseMinor);
            // Day for day, the difference is the news; against a whole period, the figure it came to.
            const beforeText = !sameDays
              ? `${money(before)} in ${comparedTo}`
              : value === before
                ? `Same as ${comparedTo}`
                : `${money(Math.abs(value - before))} ${value > before ? 'more' : 'less'} than ${comparedTo}`;
            return (
              <ScaleButton
                key={label}
                style={[
                  s.metric,
                  !stacked && { flex: 1 },
                  !incoming && (stacked ? s.metricBelow : s.metricBeside),
                ]}
                accessibilityRole="button"
                accessibilityLabel={incoming ? 'Explore income' : 'Explore spending'}
                accessibilityValue={{
                  text: before > 0 ? `${money(value)}, ${beforeText}` : money(value),
                }}
                onPress={() => onJump(incoming ? 'income' : 'cats')}
              >
                <Text style={s.caption}>{label}</Text>
                <Amount
                  style={[s.metricAmount, incoming && { color: colors.incomeText }]}
                  minor={value}
                  adjustsFontSizeToFit
                  numberOfLines={1}
                />
                {before > 0 && <Text style={s.before}>{beforeText}</Text>}
              </ScaleButton>
            );
          })}
        </View>
        {refunds > 0 && <Text style={s.under}>{money(refunds)} in refunds offset category spending.</Text>}
        {excess > 0 && <Text style={s.under}>Refunds exceeded spending by {money(excess)}.</Text>}
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel="Compare spending"
          accessibilityState={{ expanded: compare }}
          onPress={() => setCompare(true)}
          style={s.compare}
        >
          <Text style={s.linkText}>Compare</Text>
        </ScaleButton>
      </View>
      {below}
      {available.length > 1 && (
        <View accessibilityRole="tablist" style={s.views}>
          {available.map((label) => {
            const selected = label === chart;
            return (
              <ScaleButton
                key={label}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (!selected) {
                    setChangedChart(true);
                    onChart(label);
                  }
                }}
                style={s.view}
              >
                <Text style={[s.viewText, selected && s.viewTextOn]}>{label}</Text>
                <AccentRule style={!selected && s.unmarked} />
              </ScaleButton>
            );
          })}
        </View>
      )}
      <SolidFade key={chart} play={changedChart} style={available.length === 1 && { marginTop: 8 }}>
        {chart === 'Calendar' ? (
          calendar
        ) : chart === 'Pace' ? (
          <View style={s.plot}>{timeline}</View>
        ) : (
          total > 0 &&
          active && (
            <>
              {branches.map((b) => {
                const on = b === active;
                const less = b.amount < b.prior;
                return (
                  <View key={b.key}>
                    <ScaleButton
                      accessibilityRole="button"
                      accessibilityLabel={b.name + ', ' + money(b.amount)}
                      accessibilityState={{ selected: on }}
                      onPress={() => setPicked(b.key)}
                      style={s.branch}
                    >
                      <CategoryIcon
                        name={
                          b.key === 'kept' ? 'wallet-outline' : ((b.id && iconOf?.(b.id)) ?? 'shape-outline')
                        }
                        color={b.color}
                        size={19}
                        square={30}
                      />
                      <Text style={[s.name, on && s.nameOn]} numberOfLines={2}>
                        {b.name}
                      </Text>
                      <Text style={[s.value, b.key === 'kept' && { color: colors.incomeText }]}>
                        {money(b.amount)}
                      </Text>
                    </ScaleButton>
                    {on && (
                      <SolidFade key={active.key} play={picked !== null}>
                        <View style={s.detail}>
                          {showDelta && (
                            <Text
                              style={[
                                s.bold,
                                diff !== 0 && {
                                  color: less === (b.key === 'kept') ? colors.expenseText : colors.incomeText,
                                },
                              ]}
                            >
                              {change(diff)}
                            </Text>
                          )}
                          <Text style={s.copy}>{cardCopy}</Text>
                          {b.key !== 'kept' && (
                            <ScaleButton
                              style={s.link}
                              accessibilityRole="button"
                              accessibilityLabel={`${b.name}. ${detailLink}`}
                              onPress={() =>
                                b.id ? onOpen(b.id) : onJump(b.key === 'rest' ? 'allCategories' : 'cats')
                              }
                            >
                              <Text style={s.linkText}>{detailLink}</Text>
                              <Feather name="arrow-right" size={15} color={colors.link} />
                            </ScaleButton>
                          )}
                        </View>
                      </SolidFade>
                    )}
                    {/* The rule under a row is its share of the whole. */}
                    <View style={s.track}>
                      <GrowFill
                        animKey={`flow:${periodName}:${b.key}`}
                        pct={(100 * b.amount) / total}
                        style={{
                          height: 2,
                          backgroundColor: b.key === 'kept' ? colors.incomeText : colors.ink,
                        }}
                      />
                    </View>
                  </View>
                );
              })}
            </>
          )
        )}
      </SolidFade>
      {sum && (
        <ModalSheet
          visible
          title={gap ? 'How the shortfall adds up' : 'How Kept adds up'}
          onClose={() => setSum(false)}
        >
          {[
            { label: 'Income', value: money(income), color: colors.incomeText },
            { label: 'Spent, refunds taken off', value: '−' + money(spent), color: colors.expenseText },
            { label: gap ? 'Shortfall' : 'Kept', value: money(gap || kept), color: outcomeColor },
          ].map((row) => (
            <View key={row.label} style={s.sumRow} accessible>
              <Text style={s.name}>{row.label}</Text>
              <Text style={[s.value, { color: row.color }]}>{row.value}</Text>
            </View>
          ))}
          <Text style={s.copy}>
            {excess > 0
              ? `Refunds exceeded spending by ${money(excess)}.`
              : 'Money moved to savings counts as kept.'}
          </Text>
        </ModalSheet>
      )}
      {compare && (
        <ModalSheet visible title="Compare spending" onClose={() => setCompare(false)}>
          {children}
        </ModalSheet>
      )}
    </View>
  );
});
const s = themedStyles(() =>
  StyleSheet.create({
    statement: { paddingTop: 16, paddingBottom: 4 },
    eyebrow: FIGURE_LABEL,
    amount: { ...FIGURE, marginTop: 4 },
    under: FIGURE_SUB,
    adds: {
      marginTop: 10,
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.link,
    },
    compare: {
      minHeight: 44,
      minWidth: 88,
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
    },
    metrics: { flexDirection: 'row', marginTop: 16, marginBottom: 8 },
    metric: { minHeight: 48, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
    metricBeside: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.borderSoft },
    metricBelow: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    caption: { ...EYEBROW, letterSpacing: 1.6, color: theme.colors.textSecondary },
    before: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
    metricAmount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 24,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    sumRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      minHeight: 52,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    views: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, marginBottom: 8 },
    view: {
      flexGrow: 1,
      flexBasis: 90,
      minHeight: 48,
      paddingHorizontal: 4,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    viewText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
    viewTextOn: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    unmarked: { opacity: 0 },
    plot: { marginBottom: 8 },
    copy: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary },
    bold: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },
    branch: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingVertical: 8 },
    detail: { paddingLeft: 38, paddingBottom: 8 },
    track: { height: 2, marginLeft: 38, backgroundColor: theme.colors.borderSoft, overflow: 'hidden' },
    name: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    nameOn: { fontFamily: theme.font.bodyBold },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    link: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8 },
    linkText: { color: theme.colors.link, fontFamily: theme.font.bodyBold, fontSize: 13 },
  })
);
