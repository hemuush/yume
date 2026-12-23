import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { daysLeftInMonth, parseLocalIsoDate } from '@/lib/date';
import { longMonth } from '@/lib/dateLabels';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/features/home/homeInk';
import type { GoalsTotals } from './goalFigures';
import { themedStyles } from '@/theme/themedStyles';

const days = (n: number) => (n === 0 ? 'last day' : n === 1 ? '1 day left' : `${n} days left`);

/**
 * The top card of Goals: what this month still needs across the goals with a date, how much of it is in and how many
 * goals are late. With no dated goal it is the total saved. With amounts hidden the total is masked and the rest is
 * withheld, as on each tile.
 */
export function GoalsHero({ totals, today }: { totals: GoalsTotals; today: string }) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const goals = `${totals.goalCount} ${totals.goalCount === 1 ? 'goal' : 'goals'}`;
  const month = longMonth(today);
  const planned = !hideAmounts && totals.shareMinor > 0;
  const covered = totals.toAddMinor === 0;
  const label = !planned ? 'Saved toward goals' : covered ? `${month} is covered` : `${month} still needs`;
  const minor = !planned ? totals.savedMinor : covered ? totals.shareMinor : totals.toAddMinor;
  const left = days(daysLeftInMonth(parseLocalIsoDate(today)));
  const note = !planned
    ? `Across ${goals}`
    : covered
      ? `All of it is in, ${left}`
      : `${formatMoney(totals.shareMinor - totals.toAddMinor)} of ${formatMoney(totals.shareMinor)} is in, ${left}`;
  const late = totals.lateCount > 0;
  const status = hideAmounts ? null : late ? `${totals.lateCount} late` : planned ? 'On track' : null;
  return (
    <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={[balance.card, styles.spacing]}>
      <View style={[balance.lead, stacked && balance.leadStacked]}>
        <View style={balance.leadText}>
          <BalanceLabel icon="bullseye-arrow">{label}</BalanceLabel>
          {hideAmounts ? (
            <Text style={balance.figure}>{formatMaskableMoney(minor, { masked: true })}</Text>
          ) : (
            <CountUpAmount
              minor={minor}
              style={balance.figure}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )}
        </View>
        {status && (
          <View style={[styles.pill, late && styles.pillLate]}>
            <Text style={[styles.pillText, late && styles.pillTextLate]}>{status}</Text>
          </View>
        )}
      </View>
      <Text style={styles.note}>{note}</Text>
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    spacing: { marginBottom: 8 },
    pill: {
      flexShrink: 1,
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: theme.colors.incomeTint,
    },
    pillLate: { backgroundColor: theme.colors.dueRow },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.positive },
    pillTextLate: { color: theme.colors.warnInk },
    note: {
      marginTop: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
    },
  })
);
