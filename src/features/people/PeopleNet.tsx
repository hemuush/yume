import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { BalanceFact, BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/features/home/homeInk';

/**
 * Friends & Family's first card, the same washed card as Budgets, Goals and Loans: the net figure in plain ink with
 * a pill counting the open balances, one bar split between the two sides in their soft colours, and the two totals
 * (with how many people are on each side) as a facts row.
 */
export function PeopleNet({
  netMinor,
  owedToYouMinor,
  youOweMinor,
  owedCount,
  oweCount,
}: {
  netMinor: number;
  owedToYouMinor: number;
  youOweMinor: number;
  owedCount: number;
  oweCount: number;
}) {
  const stacked = useStacked();
  const people = owedCount + oweCount;
  const count = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
  const label = netMinor > 0 ? 'Net, in your favour' : netMinor < 0 ? 'Net, against you' : 'Net, even';
  const figure = `${netMinor > 0 ? '+' : netMinor < 0 ? '−' : ''}${formatMoney(Math.abs(netMinor))}`;
  const pill = `${people} ${people === 1 ? 'open balance' : 'open balances'}`;
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={balance.card}
      accessible
      accessibilityLabel={`${label}, ${figure}. Owed to you ${formatMoney(owedToYouMinor)} by ${count(owedCount)}. You owe ${formatMoney(youOweMinor)} to ${count(oweCount)}.`}
    >
      <View style={[balance.lead, stacked && balance.leadStacked]}>
        <View style={balance.leadText}>
          <BalanceLabel icon="account-group-outline">{label}</BalanceLabel>
          <Text
            style={balance.figure}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          >
            {figure}
          </Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>{pill}</Text>
        </View>
      </View>
      <View style={styles.rail} accessible={false} importantForAccessibility="no-hide-descendants">
        {owedToYouMinor > 0 && (
          <View
            style={[styles.segment, { flexGrow: owedToYouMinor, backgroundColor: theme.colors.slice.saved }]}
          />
        )}
        {youOweMinor > 0 && (
          <View
            style={[styles.segment, { flexGrow: youOweMinor, backgroundColor: theme.colors.slice.spent }]}
          />
        )}
      </View>
      <View style={[balance.facts, stacked && balance.factsStacked]}>
        <BalanceFact
          label={`Owed to you · ${count(owedCount)}`}
          value={`+${formatMoney(owedToYouMinor)}`}
          color={theme.colors.incomeText}
        />
        <BalanceFact
          label={`You owe · ${count(oweCount)}`}
          value={formatMoney(youOweMinor)}
          color={theme.colors.expenseText}
          divider={!stacked}
        />
      </View>
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    pill: {
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: homeInk.chip,
    },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.link },
    rail: { flexDirection: 'row', gap: 2, height: 7, marginTop: 8 },
    segment: { flexBasis: 0, flexShrink: 1, borderRadius: 4 },
  })
);
