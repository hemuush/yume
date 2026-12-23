import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { GrowFill } from '@/components/GrowFill';
import { CountUpAmount } from '@/components/CountUpAmount';
import { BalanceFact, BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/features/home/homeInk';
import type { GoalsTotals } from './goalPlan';
import { themedStyles } from '@/theme/themedStyles';

/**
 * First card on Savings goals, a washed card like Budgets: the total saved across active goals with the share of
 * their targets as a pill; a bar in four quarters; then Target, Still to save and the monthly amount that keeps them
 * on pace as three facts. With savings amounts hidden, the figure is masked and the share, bar and facts are
 * withheld, as on each goal tile.
 */
export function GoalsHero({ totals }: { totals: GoalsTotals }) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const goals = `${totals.goalCount} ${totals.goalCount === 1 ? 'goal' : 'goals'}`;
  const percent = Math.max(0, Math.min(100, totals.percent));
  const left = Math.max(0, totals.targetMinor - totals.savedMinor);
  return (
    <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={[balance.card, styles.spacing]}>
      <View style={[balance.lead, stacked && balance.leadStacked]}>
        <View style={balance.leadText}>
          <BalanceLabel icon="bullseye-arrow">Saved toward goals</BalanceLabel>
          {hideAmounts ? (
            <Text style={balance.figure}>{formatMaskableMoney(totals.savedMinor, { masked: true })}</Text>
          ) : (
            <CountUpAmount
              minor={totals.savedMinor}
              style={balance.figure}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )}
        </View>
        {!hideAmounts && (
          <View style={styles.pill}>
            <Text
              style={styles.pillText}
            >{`${left > 0 ? Math.min(99, Math.round(percent)) : Math.round(percent)}% saved`}</Text>
          </View>
        )}
      </View>
      {!hideAmounts ? (
        <>
          <View style={styles.bar} accessible={false} importantForAccessibility="no-hide-descendants">
            {[0, 1, 2, 3].map((quarter) => (
              <View key={quarter} style={styles.quarter}>
                <GrowFill
                  animKey={`goals-hero:${quarter}`}
                  pct={(percent - quarter * 25) * 4}
                  style={styles.quarterFill}
                />
              </View>
            ))}
          </View>
          <View style={[balance.facts, stacked && balance.factsStacked]}>
            <BalanceFact label="Target" value={formatMoney(totals.targetMinor)} />
            <BalanceFact label="Still to save" value={formatMoney(left)} divider={!stacked} />
            <BalanceFact
              label={`A month · ${goals}`}
              value={totals.perMonthMinor > 0 ? formatMoney(totals.perMonthMinor) : '—'}
              divider={!stacked}
            />
          </View>
        </>
      ) : (
        <Text style={balance.label}>{goals}</Text>
      )}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    spacing: { marginBottom: 8 },
    pill: {
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: homeInk.chip,
    },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.link },
    bar: { flexDirection: 'row', gap: 3, height: 8, marginTop: 10 },
    quarter: { flex: 1, borderRadius: 4, overflow: 'hidden', backgroundColor: homeInk.rest },
    quarterFill: { height: 8, backgroundColor: theme.colors.slice.saved },
  })
);
