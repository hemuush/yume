import { useStacked } from '@/hooks/useStacked';
import { Amount } from '@/components/Amount';
import { ModalSheet } from '@/components/ModalSheet';
import { GrowFill } from '@/components/GrowFill';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { AccentRule } from '@/components/AccentRule';
import { CategoryIcon } from '@/components/CategoryIcon';
import { REPORT_LIGHT, SoftLight } from '@/components/SoftLight';
import { EYEBROW, FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { styles as shared } from './reports.styles';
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
  perDayMinor = null,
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
  /** What a day came to, beside the spending figure; null until it is known. */
  perDayMinor?: number | null;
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
  // Pace and Calendar are about spending, so they lead with it; Money flow leads with what was kept.
  const leadsSpent = chart !== 'Money flow' && spent > 0;
  const so = inProgress ? ' so far' : '';
  const before = { income: roundedMinor(previous.incomeMinor), spent: roundedMinor(previous.expenseMinor) };
  // Day for day, the difference is the news; against a whole period, the figure it came to.
  const againstBefore = (value: number, was: number) =>
    !sameDays
      ? `${money(was)} in ${comparedTo}`
      : value === was
        ? `Same as ${comparedTo}`
        : `${money(Math.abs(value - was))} ${value > was ? 'more' : 'less'} than ${comparedTo}`;
  const spokenValue = (value: number, was: number) => ({
    text: was > 0 ? `${money(value)}, ${againstBefore(value, was)}` : money(value),
  });
  const perDay = perDayMinor != null && perDayMinor > 0 ? `${money(roundedMinor(perDayMinor))} a day` : '';
  const spentSub = [before.spent > 0 ? againstBefore(spent, before.spent) : '', perDay]
    .filter(Boolean)
    .join(' · ');
  const keptSub =
    income > 0
      ? gap
        ? 'Income covered ' + coveredPct(income, spent) + '% of spending'
        : 100 - Math.round((spent / income) * 100) + '% of income kept, including savings'
      : '';
  const keptLabel = `${gap ? 'Shortfall' : 'Kept'}, ${money(gap || kept)}. How it adds up`;

  const figures = {
    income: {
      label: 'Income',
      value: income,
      was: before.income > 0 ? againstBefore(income, before.income) : '',
      color: colors.incomeText,
      spoken: 'Explore income',
      onPress: () => onJump('income'),
    },
    spent: {
      label: 'Spent',
      value: spent,
      was: before.spent > 0 ? againstBefore(spent, before.spent) : '',
      color: colors.textPrimary,
      spoken: 'Explore spending',
      onPress: () => onJump('cats'),
    },
    kept: {
      label: gap ? 'Shortfall' : 'Kept',
      value: gap || kept,
      was: 'How it adds up ›',
      color: outcomeColor,
      spoken: keptLabel,
      onPress: () => setSum(true),
    },
  };
  const metrics = (
    <>
      <View style={[s.metrics, stacked && { flexDirection: 'column' }]}>
        {(leadsSpent ? [figures.income, figures.kept] : [figures.income, figures.spent]).map((f, index) => (
          <ScaleButton
            key={f.label}
            style={[
              s.metric,
              !stacked && { flex: 1 },
              index > 0 && (stacked ? s.metricBelow : s.metricBeside),
            ]}
            accessibilityRole="button"
            accessibilityLabel={f.spoken}
            accessibilityValue={
              f === figures.kept
                ? undefined
                : spokenValue(f.value, f === figures.income ? before.income : before.spent)
            }
            onPress={f.onPress}
          >
            <Text style={s.caption}>{f.label}</Text>
            <Amount
              style={[s.metricAmount, { color: f.color }]}
              minor={f.value}
              adjustsFontSizeToFit
              numberOfLines={1}
            />
            {!!f.was && <Text style={[s.before, f === figures.kept && s.beforeLink]}>{f.was}</Text>}
          </ScaleButton>
        ))}
      </View>
      {leadsSpent && !!keptSub && (
        <>
          {/* How much of the income is spent; full once spending has passed it. */}
          <View style={s.coverage}>
            <GrowFill
              animKey={`income-spent:${periodName}`}
              pct={Math.min(100, (100 * spent) / income)}
              style={{ height: 2, backgroundColor: gap ? colors.expenseText : colors.data }}
            />
          </View>
          <Text style={s.under}>{keptSub}</Text>
        </>
      )}
      <ScaleButton
        accessibilityRole="button"
        accessibilityLabel="Compare spending"
        accessibilityState={{ expanded: compare }}
        onPress={() => setCompare(true)}
        style={s.compare}
      >
        <Text style={s.linkText}>Compare</Text>
      </ScaleButton>
    </>
  );
  return (
    <View>
      <View style={s.statement}>
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel={leadsSpent ? figures.spent.spoken : keptLabel}
          accessibilityValue={leadsSpent ? spokenValue(spent, before.spent) : undefined}
          onPress={leadsSpent ? figures.spent.onPress : figures.kept.onPress}
        >
          <SoftLight height={REPORT_LIGHT} />
          <Text style={s.eyebrow}>
            {leadsSpent ? `Spent${so}` : `${gap ? 'Shortfall' : 'Kept'} · ${periodName}${so}`}
          </Text>
          <Amount
            minor={leadsSpent ? spent : gap || kept}
            style={[s.amount, { color: leadsSpent ? colors.textPrimary : outcomeColor }]}
            maxFontSizeMultiplier={HEADLINE_FONT_SCALE}
            adjustsFontSizeToFit
            numberOfLines={1}
          />
          {!!(leadsSpent ? spentSub : keptSub) && (
            <Text style={s.under}>{leadsSpent ? spentSub : keptSub}</Text>
          )}
          {!leadsSpent && <Text style={s.adds}>How it adds up ›</Text>}
        </ScaleButton>
        {refunds > 0 && <Text style={s.under}>{money(refunds)} in refunds offset category spending.</Text>}
        {excess > 0 && <Text style={s.under}>Refunds exceeded spending by {money(excess)}.</Text>}
        {!leadsSpent && metrics}
        {leadsSpent && chart === 'Pace' && <View style={s.plot}>{timeline}</View>}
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
          <>
            {calendar}
            {/* Income, Kept with its sum, and Compare stay in reach here too; without spending they are above. */}
            {leadsSpent && metrics}
          </>
        ) : chart === 'Pace' ? (
          leadsSpent ? (
            metrics
          ) : (
            <View style={s.plot}>{timeline}</View>
          )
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
                          backgroundColor: b.key === 'kept' ? colors.incomeText : colors.data,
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
            {
              label: 'Income',
              icon: 'arrow-down-left' as const,
              value: money(income),
              color: colors.incomeText,
            },
            {
              label: 'Spent, refunds taken off',
              icon: 'shopping-cart' as const,
              value: '−' + money(spent),
              color: colors.textPrimary,
            },
            {
              label: gap ? 'Shortfall' : 'Kept',
              icon: 'save' as const,
              value: money(gap || kept),
              color: outcomeColor,
            },
          ].map((row, i) => (
            <View key={row.label} style={s.sumRow} accessible>
              {i > 0 && <View style={shared.rowRule} />}
              <Feather name={row.icon} size={18} color={row.color} style={s.sumIcon} />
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
    metricBeside: { borderLeftWidth: 1, borderLeftColor: theme.colors.borderSoft },
    metricBelow: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    caption: { ...EYEBROW, letterSpacing: 1.6, color: theme.colors.textSecondary },
    coverage: { height: 2, marginBottom: 8, backgroundColor: theme.colors.borderSoft, overflow: 'hidden' },
    before: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
    beforeLink: { fontFamily: theme.font.bodyBold, color: theme.colors.link },
    metricAmount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 24,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    sumIcon: { width: 30, textAlign: 'center' },
    sumRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      minHeight: 52,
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
    plot: { marginTop: 8, marginBottom: 8 },
    copy: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary },
    bold: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },
    branch: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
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
