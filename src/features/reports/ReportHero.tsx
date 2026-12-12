import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { GrowFill } from '@/components/GrowFill';
import { Amount } from '@/components/Amount';
import { CountUpAmount } from '@/components/CountUpAmount';
import { theme } from '@/constants/theme';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { homeInk } from '@/features/home/homeInk';
import type { BudgetCover } from './reportsInsights';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

// The true minus sign on screen, as Home and Activity show it.
const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));

/** Under this share of the budget the bar is calm; from here to the limit it warns; past it, it turns red. */
const NEAR_BUDGET = 0.85;

/**
 * Reports' first card, kept to what answers "how is the month going": what was spent, the pace, the budget
 * as one bar (when there is one), then income and what was kept. The day-by-day picture is the calendar
 * under it, so this card carries no chart.
 */
export function ReportHero({
  periodName,
  inProgress,
  spentMinor,
  perDayMinor,
  budget,
  incomeMinor,
  previousIncomeMinor,
  comparedTo,
  animKey,
  stepper,
}: {
  periodName: string;
  inProgress: boolean;
  spentMinor: number;
  perDayMinor: number | null;
  /** The month's budgets and what has been spent inside them (not the whole month's spending). */
  budget: BudgetCover | null;
  incomeMinor: number;
  previousIncomeMinor: number;
  comparedTo: string;
  animKey: string;
  /** The ‹ period › row at the top of the card. */
  stepper?: ReactNode;
}) {
  const stacked = useStacked();
  const used = budget ? budget.spentMinor / budget.limitMinor : 0;
  const over = budget != null && used > 1;
  const near = budget != null && !over && used >= NEAR_BUDGET;
  const barColor = over ? homeInk.negative : near ? theme.colors.warnInk : homeInk.text;
  // Side by side, the three columns share the row; stacked (a narrow phone or large text) they are as tall as
  // their own content. A zero flex basis in a column has no height to share, so the lines drew over each other.
  const share = (grow: number) => (stacked ? null : { flexGrow: grow, flexShrink: 1, flexBasis: 0 });
  const kept = incomeMinor - spentMinor;
  const keptPct = incomeMinor > 0 ? Math.round((kept / incomeMinor) * 100) : null;
  const incomeChange =
    previousIncomeMinor > 0 ? Math.round((incomeMinor / previousIncomeMinor - 1) * 100) : null;
  // The period is named in the header; a screen reader still hears it with the figure.
  const spentSpoken = `Spent in ${periodName}${inProgress ? ' so far' : ''}, ${money(spentMinor)}${
    perDayMinor != null && perDayMinor > 0 ? `, ${money(perDayMinor)} a day` : ''
  }`;
  return (
    <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.card}>
      {stepper}
      <View style={styles.lead}>
        <View style={styles.kpi} accessible accessibilityLabel={spentSpoken}>
          <Text style={styles.kpiLabel}>{`Spent${inProgress ? ' so far' : ''}`}</Text>
          <CountUpAmount
            minor={roundedMinor(spentMinor)}
            style={styles.figure}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
          {perDayMinor != null && perDayMinor > 0 && (
            <Text style={styles.kpiSub}>{`${money(perDayMinor)} a day`}</Text>
          )}
        </View>
      </View>
      {budget && (
        <View style={styles.budget} accessible accessibilityLabel={budgetSpoken(budget)}>
          <View style={styles.budgetHead}>
            <Text style={styles.budgetText}>{`${budget.count} budget${budget.count === 1 ? '' : 's'}`}</Text>
            <Text style={[styles.balance, over && styles.bad, near && styles.near]}>
              {budgetBalance(budget)}
            </Text>
          </View>
          <View style={styles.track}>
            <GrowFill
              animKey={`report-budget:${animKey}`}
              pct={used * 100}
              style={[styles.fill, { backgroundColor: barColor }]}
            />
          </View>
          <Text
            style={styles.budgetText}
          >{`${money(budget.spentMinor)} of ${money(budget.limitMinor)} used`}</Text>
        </View>
      )}
      <View style={[styles.kpis, stacked && styles.kpisStacked]}>
        <View style={[styles.kpi, share(1.25)]}>
          <Text style={styles.kpiLabel}>Income</Text>
          <Amount
            minor={roundedMinor(incomeMinor)}
            style={styles.kpiValue}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
          {/* A period still going is not like for like with the whole one before, so a percentage ("↓ 65%") would alarm
              for nothing: it says what the other one came to, and the reader sets the two side by side. */}
          {inProgress && previousIncomeMinor > 0 && (
            <Text style={styles.kpiSub}>{`${money(previousIncomeMinor)} in ${comparedTo}`}</Text>
          )}
          {!inProgress && incomeChange != null && incomeChange !== 0 && (
            <Text style={[styles.kpiSub, incomeChange > 0 && styles.good]}>
              {`${incomeChange > 0 ? '↑' : '↓'} ${Math.abs(incomeChange)}% vs ${comparedTo}`}
            </Text>
          )}
        </View>
        <View style={[styles.kpi, share(1)]}>
          <Text style={styles.kpiLabel}>{kept < 0 ? 'Shortfall' : 'Kept'}</Text>
          <Text
            style={[styles.kpiValue, kept < 0 ? styles.bad : styles.good]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          >
            {kept < 0 ? '−' : ''}
            {money(Math.abs(kept))}
          </Text>
          <Text style={styles.kpiSub}>
            {keptPct != null ? `${Math.abs(keptPct)}% of income` : 'No income recorded'}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
}

function budgetBalance(b: BudgetCover) {
  const remaining = b.limitMinor - b.spentMinor;
  if (remaining === 0) return 'Limit reached';
  return `${money(Math.abs(remaining))} ${remaining < 0 ? 'over' : 'left'}`;
}

const budgetSpoken = (b: BudgetCover) =>
  `${b.count} budget${b.count === 1 ? '' : 's'}: ${money(b.spentMinor)} of ${money(b.limitMinor)} used, ${budgetBalance(b)}`;

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
      borderRadius: 28,
      marginBottom: 12,
      paddingHorizontal: 16,
      paddingVertical: 16,
      ...theme.shadow.card,
    },
    lead: { marginBottom: 4, alignItems: 'center' },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 42,
      lineHeight: 48,
      letterSpacing: -1.6,
      textAlign: 'center',
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    budget: { marginTop: 6, marginBottom: 10, gap: 6 },
    budgetHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: 4,
    },
    balance: {
      fontFamily: theme.font.bodyBold,
      fontSize: 14,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    near: { color: theme.colors.warnInk },
    track: { backgroundColor: homeInk.divider, height: 8, borderRadius: 4, overflow: 'hidden' },
    fill: { height: 8, borderRadius: 4 },
    budgetText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: homeInk.secondary,
      textAlign: 'center',
    },
    kpis: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    kpisStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
    // Income gets the most room (1.25): it carries the long line ("↑ 8% so far vs the month before"), which needs that
    // width to stay on two lines at 360 dp; Spent leads (1.1). See `share`.
    kpi: { minWidth: 0, alignItems: 'center' },
    kpiLabel: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    kpiValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 16,
      lineHeight: 26,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    kpiSub: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
      textAlign: 'center',
    },
    good: { color: homeInk.positive },
    bad: { color: homeInk.negative },
  })
);
