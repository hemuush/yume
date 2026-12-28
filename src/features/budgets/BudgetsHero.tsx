import { chartColor } from '@/lib/categoryTone';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/theme/ink';
import { BalanceFact, BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { ROW_LAYOUT } from '@/lib/animation';
import ReanimatedAnimated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import type { BudgetsHeroFigures, BudgetsTone } from './budgetsOverview';

const KEY_SIZE = 3;

function KeyItem({ color, name }: { color: string; name: string }) {
  return (
    <View style={styles.keyItem}>
      <View style={[styles.keyDot, { backgroundColor: color }]} />
      <Text style={styles.keyText} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

const PILL: Record<BudgetsTone, string> = { ok: 'On track', ahead: 'Ahead of pace', over: 'Over budget' };

/** One budget's share of the month's spending, drawn as a segment of the card's bar in its category colour. */
interface HeroSegment {
  id: string;
  name: string;
  spentMinor: number;
  color: string;
}

/**
 * The top card of Budgets: what is left (or over) across all limits and the month's state as a pill; one bar whose
 * segments are the budgets' spending in their own colours, the grey remainder being what is left, with a mark
 * where an even spend would be today and a key to the biggest three; then Spent,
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
  const allowance = h.perDayMinor != null ? ` ${formatMoney(h.perDayMinor)} a day, ${daysLeft}.` : '';
  const spoken = `${over ? 'Over' : 'Left'} this month, ${formatMoney(over ? h.overMinor : h.leftMinor)}. ${formatMoney(h.spentMinor)} spent of ${formatMoney(h.limitMinor)}. An even month would be at ${formatMoney(evenPaceMinor)} by today.${allowance} ${status}.`;
  const shown = segments.filter((segment) => segment.spentMinor > 0);
  const biggest = [...shown].sort((a, b) => b.spentMinor - a.spentMinor).slice(0, KEY_SIZE);
  // The bar spans the limit, or all the spending once that passes it.
  const todayPct = Math.min(100, (evenPaceMinor / Math.max(h.limitMinor, h.spentMinor, 1)) * 100);
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={[balance.card, styles.card]}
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
      <View style={styles.bar} accessible={false} importantForAccessibility="no-hide-descendants">
        <View style={styles.rail}>
          {shown.map((segment) => (
            <ReanimatedAnimated.View
              key={segment.id}
              layout={ROW_LAYOUT}
              style={[
                styles.segment,
                { flexGrow: segment.spentMinor, backgroundColor: chartColor(segment.color) },
              ]}
            />
          ))}
          {h.leftMinor > 0 && (
            <ReanimatedAnimated.View
              layout={ROW_LAYOUT}
              style={[styles.segment, styles.rest, { flexGrow: h.leftMinor }]}
            />
          )}
        </View>
        <View style={[styles.today, { left: `${todayPct}%` }]} />
        <View style={styles.todayRow}>
          <Text style={[styles.todayText, { left: `${Math.min(94, Math.max(6, todayPct))}%` }]}>today</Text>
        </View>
        {biggest.length > 0 && (
          <View style={styles.key}>
            {biggest.map((segment) => (
              <KeyItem key={segment.id} color={chartColor(segment.color)} name={segment.name} />
            ))}
            {h.leftMinor > 0 && <KeyItem color={homeInk.rest} name="Left" />}
          </View>
        )}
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
      {!!h.nestedCount && <Text style={styles.note}>Subcategory limits count inside their parent’s.</Text>}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    figureOver: { color: theme.colors.expenseText },
    card: { borderRadius: theme.radius.xl },
    bar: { marginTop: 10 },
    rail: { flexDirection: 'row', gap: 2, height: 8 },
    today: {
      position: 'absolute',
      top: -4,
      width: 2,
      height: 16,
      marginLeft: -1,
      borderRadius: 1,
      backgroundColor: homeInk.text,
    },
    todayRow: { minHeight: 16, marginTop: 4 },
    todayText: {
      alignSelf: 'flex-start',
      width: 44,
      marginLeft: -22,
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      color: homeInk.secondary,
    },
    key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, marginTop: 2 },
    keyItem: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
    keyDot: { width: 7, height: 7, borderRadius: 4 },
    keyText: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    segment: { flexBasis: 0, flexShrink: 1, borderRadius: 4 },
    rest: { backgroundColor: homeInk.rest },
    pill: {
      flexShrink: 1,
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: theme.radius.pill,
    },
    pill_ok: { backgroundColor: theme.colors.incomeTint },
    pill_ahead: { backgroundColor: theme.colors.dueRow },
    pill_over: { backgroundColor: theme.colors.expenseTint },
    pillText_ok: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.positive },
    pillText_ahead: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.warnInk },
    pillText_over: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.negative },
    note: {
      marginTop: 8,
      fontFamily: theme.font.body,
      fontSize: 12,
      color: homeInk.secondary,
    },
  })
);
