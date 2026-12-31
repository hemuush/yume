import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { balanceStyles as balance } from '@/components/BalanceSummary';
import { theme } from '@/constants/theme';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/theme/ink';
import { stateColor, stateTint, type BudgetRowState } from './budgetRowState';
import type { BudgetsHeroFigures } from './budgetsOverview';

/**
 * The top card of Budgets: what is left (or over) across all limits with the month's state as a pill, one bar of
 * what is used with a mark where an even spend would be today, then what a day allows and what was spent.
 */
export function BudgetsHero({ figures: h }: { figures: BudgetsHeroFigures }) {
  const over = h.spentMinor > h.limitMinor;
  const daysLeft = h.daysLeft === 0 ? 'last day' : `${h.daysLeft} ${h.daysLeft === 1 ? 'day' : 'days'} left`;
  const evenPaceMinor = Math.round((h.limitMinor * h.expectedPct) / 100);
  const tone: BudgetRowState = h.overCount > 0 || over ? 'over' : h.tone;
  const status = over
    ? 'Over budget'
    : h.overCount > 0
      ? `${h.overCount} over`
      : h.tone === 'ahead'
        ? 'Ahead of pace'
        : 'On track';
  const usedPct = h.limitMinor > 0 ? Math.min(100, (h.spentMinor / h.limitMinor) * 100) : 0;
  const bar = over ? 'over' : usedPct > h.expectedPct + 10 ? 'ahead' : 'ok';
  const figure = formatMoneyExact(over ? h.overMinor : h.leftMinor);
  // Nothing is left to spread once over; on the last day there are no days to spread it over.
  const perDay = h.perDayMinor != null ? formatMoney(h.perDayMinor) : h.leftMinor <= 0 ? formatMoney(0) : '—';
  const allowance = h.perDayMinor != null ? ` ${perDay} a day, ${daysLeft}.` : '';
  const spoken = `${over ? 'Over' : 'Left'} this month, ${figure}. ${formatMoneyExact(h.spentMinor)} spent of ${formatMoneyExact(h.limitMinor)}. An even month would be at ${formatMoney(evenPaceMinor)} by today.${allowance} ${status}.`;
  return (
    <LinearGradient
      colors={[over ? theme.colors.expenseTint : homeInk.panelTop, homeInk.panelBottom]}
      style={[balance.card, styles.card]}
      accessible
      accessibilityLabel={spoken}
    >
      <View style={styles.head}>
        <Text style={styles.label}>{over ? 'Over this month' : 'Left this month'}</Text>
        <View style={[styles.pill, { backgroundColor: stateTint(tone) }]}>
          <View style={[styles.dot, { backgroundColor: stateColor(tone) }]} />
          <Text style={[styles.pillText, { color: stateColor(tone) }]}>{status}</Text>
        </View>
      </View>
      <View style={styles.lead}>
        <Text style={[styles.figure, over && styles.figureOver]}>{figure}</Text>
        <Text style={styles.of}>{`of ${formatMoneyExact(h.limitMinor)}`}</Text>
      </View>
      <View style={styles.bar} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={styles.rail}>
          <View style={[styles.used, { width: `${usedPct}%`, backgroundColor: stateColor(bar) }]} />
        </View>
        <View style={[styles.today, { left: `${h.expectedPct}%` }]} />
      </View>
      <View style={styles.foot}>
        <Text style={styles.footText}>
          <Text style={styles.footFigure}>{perDay}</Text>
          {` a day · ${daysLeft}`}
        </Text>
        <Text style={styles.footText}>
          <Text style={styles.footFigure}>{formatMoneyExact(h.spentMinor)}</Text>
          {' spent'}
        </Text>
      </View>
      {!!h.nestedCount && <Text style={styles.note}>Subcategory limits count inside their parent’s.</Text>}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { borderRadius: theme.radius.xl },
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: homeInk.secondary },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: theme.radius.pill,
    },
    dot: { width: 6, height: 6, borderRadius: 3 },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12 },
    lead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 7 },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 34,
      letterSpacing: -1.3,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    figureOver: { color: theme.colors.expenseText },
    of: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    bar: { marginTop: 6 },
    rail: { height: 9, borderRadius: 5, overflow: 'hidden', backgroundColor: theme.colors.home.control },
    used: { height: 9, borderRadius: 5 },
    today: {
      position: 'absolute',
      top: -3,
      width: 2,
      height: 15,
      marginLeft: -1,
      borderRadius: 1,
      backgroundColor: homeInk.text,
      opacity: 0.55,
    },
    foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4, marginTop: 8 },
    footText: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    footFigure: { fontFamily: theme.font.bodyBold, color: homeInk.text, fontVariant: ['tabular-nums'] },
    note: { marginTop: 8, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
  })
);
