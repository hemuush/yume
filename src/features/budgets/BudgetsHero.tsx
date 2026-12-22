import { chartColor } from '@/lib/categoryTone';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import { BalanceFact, BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { LinearGradient } from 'expo-linear-gradient';
import type { BudgetsHeroFigures, BudgetsTone } from './budgetsOverview';

const PILL: Record<BudgetsTone, string> = { ok: 'On track', ahead: 'Ahead of pace', over: 'Over budget' };

/** One budget's share of the month's spending, drawn as a segment of the card's bar in its category colour. */
export interface HeroSegment {
  id: string;
  spentMinor: number;
  color: string;
}

/**
 * The top card of Budgets: what is left (or over) across all limits and the month's state as a pill; one bar whose
 * segments are the budgets' spending in their own colours, the grey remainder being what is left; then Spent,
 * Budgeted and the daily allowance with the days left, as three facts.
 */
export function BudgetsHero({
  figures: h,
  segments = [],
}: {
  figures: BudgetsHeroFigures;
  segments?: HeroSegment[];
}) {
  const stacked = useStacked();
  const over = h.spentMinor > h.limitMinor;
  const daysLeft = h.daysLeft === 0 ? 'Last day' : `${h.daysLeft} ${h.daysLeft === 1 ? 'day' : 'days'} left`;
  const evenPaceMinor = Math.round((h.limitMinor * h.expectedPct) / 100);
  const pill = StyleSheet.flatten([styles.pill, styles[`pill_${h.tone}`]]);
  const pillText = styles[`pillText_${h.tone}`];
  const status =
    h.overCount > 0 && !over
      ? h.overCount === 1
        ? '1 category over'
        : `${h.overCount} categories over`
      : PILL[h.tone];
  const spoken = `${over ? 'Over' : 'Left'} this month, ${formatMoney(over ? h.overMinor : h.leftMinor)}. ${formatMoney(h.spentMinor)} spent of ${formatMoney(h.limitMinor)}. An even month would be at ${formatMoney(evenPaceMinor)} by today. ${status}.`;
  const shown = segments.filter((segment) => segment.spentMinor > 0);
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={balance.card}
      accessible
      accessibilityLabel={spoken}
    >
      <View style={[balance.lead, stacked && balance.leadStacked]}>
        <View style={balance.leadText}>
          <BalanceLabel icon="wallet-outline">{over ? 'Over this month' : 'Left this month'}</BalanceLabel>
          <CountUpAmount
            minor={over ? h.overMinor : h.leftMinor}
            style={[balance.figure, over && styles.figureOver]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
        </View>
        <View style={pill}>
          <Text style={pillText}>{status}</Text>
        </View>
      </View>
      <View style={styles.rail} accessible={false} importantForAccessibility="no-hide-descendants">
        {shown.map((segment) => (
          <View
            key={segment.id}
            style={[
              styles.segment,
              { flexGrow: segment.spentMinor, backgroundColor: chartColor(segment.color) },
            ]}
          />
        ))}
        {h.leftMinor > 0 && <View style={[styles.segment, styles.rest, { flexGrow: h.leftMinor }]} />}
      </View>
      <View style={[balance.facts, stacked && balance.factsStacked]}>
        <BalanceFact label="Spent" value={formatMoney(h.spentMinor)} />
        <BalanceFact label="Budgeted" value={formatMoney(h.limitMinor)} divider={!stacked} />
        <BalanceFact
          label={`A day · ${daysLeft}`}
          value={h.perDayMinor != null ? formatMoney(h.perDayMinor) : '—'}
          divider={!stacked}
        />
      </View>
      {!!h.nestedCount && (
        <Text style={styles.note}>Subcategory limits are included in their parent budget totals.</Text>
      )}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    figureOver: { color: theme.colors.expenseText },
    rail: { flexDirection: 'row', gap: 2, height: 8, marginTop: 10 },
    segment: { flexBasis: 0, flexShrink: 1, borderRadius: 4 },
    rest: { backgroundColor: homeInk.rest },
    pill: { flexShrink: 1, marginTop: 2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 },
    pill_ok: { backgroundColor: theme.colors.incomeTint },
    pill_ahead: { backgroundColor: theme.colors.dueRow },
    pill_over: { backgroundColor: theme.colors.expenseTint },
    pillText_ok: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.positive },
    pillText_ahead: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: theme.colors.warnInk },
    pillText_over: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.negative },
    note: {
      marginTop: 8,
      fontFamily: theme.font.body,
      fontSize: 12,
      color: homeInk.secondary,
    },
  })
);
