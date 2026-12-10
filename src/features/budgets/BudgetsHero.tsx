import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import { screenStyles } from '@/components/screenStyles';
import type { BudgetsHeroFigures, BudgetsTone } from './budgetsOverview';

const PILL: Record<BudgetsTone, string> = { ok: 'On pace', ahead: 'Ahead of pace', over: 'Over budget' };

/**
 * The top card of Budgets, kept to one glance: what is left (or over) across all limits and how much of them is
 * used, then the month's state as a pill with the daily allowance and the days left. Where each budget stands is
 * the grid under it, so this card carries no bar.
 */
export function BudgetsHero({ figures: h }: { figures: BudgetsHeroFigures }) {
  const stacked = useStacked();
  const over = h.spentMinor > h.limitMinor;
  const daysLeft = h.daysLeft === 0 ? 'Last day' : `${h.daysLeft} ${h.daysLeft === 1 ? 'day' : 'days'} left`;
  const usedPercent = h.limitMinor > 0 ? Math.round((h.spentMinor / h.limitMinor) * 100) : 0;
  const evenPaceMinor = Math.round((h.limitMinor * h.expectedPct) / 100);
  const pill = StyleSheet.flatten([styles.pill, styles[`pill_${h.tone}`]]);
  const pillText = styles[`pillText_${h.tone}`];
  const spoken = `${over ? 'Over' : 'Left'} this month, ${formatMoney(over ? h.overMinor : h.leftMinor)}. ${formatMoney(h.spentMinor)} spent of ${formatMoney(h.limitMinor)}. An even month would be at ${formatMoney(evenPaceMinor)} by today. ${PILL[h.tone]}.`;
  return (
    <View
      style={[screenStyles.card, styles.card, stacked && styles.cardStacked]}
      accessible
      accessibilityLabel={spoken}
    >
      <View style={styles.lead}>
        <Text style={styles.label}>{over ? 'Over this month' : 'Left this month'}</Text>
        <CountUpAmount
          minor={over ? h.overMinor : h.leftMinor}
          style={[styles.figure, over && styles.figureOver]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
        />
        <Text style={styles.sub}>{`${usedPercent}% of ${formatMoney(h.limitMinor)} used`}</Text>
      </View>
      <View style={[styles.side, stacked && styles.sideStacked]}>
        <View style={pill}>
          <Text style={pillText}>{PILL[h.tone]}</Text>
        </View>
        {h.perDayMinor != null && <Text style={styles.perDay}>{`${formatMoney(h.perDayMinor)} a day`}</Text>}
        <Text style={styles.sub}>{daysLeft}</Text>
      </View>
      {!!h.nestedCount && (
        <Text style={styles.note}>Subcategory limits are included in their parent budget totals.</Text>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 26,
      marginBottom: 0,
    },
    cardStacked: { flexDirection: 'column', alignItems: 'stretch' },
    lead: { flexShrink: 1, minWidth: 0 },
    label: { fontFamily: theme.font.body, fontSize: 12.5, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 32,
      lineHeight: 38,
      letterSpacing: -0.8,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    figureOver: { color: theme.colors.expenseText },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    side: { alignItems: 'flex-end', gap: 2 },
    sideStacked: { alignItems: 'flex-start' },
    perDay: {
      fontFamily: theme.font.bodyBold,
      fontSize: 14,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, marginBottom: 4 },
    pill_ok: { backgroundColor: theme.colors.incomeTint },
    pill_ahead: { backgroundColor: theme.colors.dueRow },
    pill_over: { backgroundColor: theme.colors.expenseTint },
    pillText_ok: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.positive },
    pillText_ahead: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: theme.colors.warnInk },
    pillText_over: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.negative },
    note: {
      width: '100%',
      fontFamily: theme.font.body,
      fontSize: 12,
      color: homeInk.secondary,
    },
  })
);
