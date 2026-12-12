import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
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
      style={styles.card}
      accessible
      accessibilityLabel={`${label}, ${figure}. Owed to you ${formatMoney(owedToYouMinor)} by ${count(owedCount)}. You owe ${formatMoney(youOweMinor)} to ${count(oweCount)}.`}
    >
      <View style={[styles.lead, stacked && styles.leadStacked]}>
        <View style={styles.leadText}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.figure} numberOfLines={stacked ? undefined : 1} adjustsFontSizeToFit={!stacked}>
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
      <View style={[styles.facts, stacked && styles.factsStacked]}>
        <View style={[styles.fact, stacked && styles.factStacked]}>
          <Text style={styles.factLabel}>Owed to you · {count(owedCount)}</Text>
          <Text
            style={[styles.factValue, { color: theme.colors.incomeText }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            +{formatMoney(owedToYouMinor)}
          </Text>
        </View>
        <View style={[styles.fact, stacked && styles.factStacked, !stacked && styles.factDivider]}>
          <Text style={styles.factLabel}>You owe · {count(oweCount)}</Text>
          <Text
            style={[styles.factValue, { color: theme.colors.expenseText }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatMoney(youOweMinor)}
          </Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 10,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    lead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    leadStacked: { flexDirection: 'column', gap: 4 },
    leadText: { flexShrink: 1, minWidth: 0 },
    label: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 32,
      lineHeight: 38,
      letterSpacing: -1,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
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
    facts: {
      flexDirection: 'row',
      marginTop: 8,
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    factsStacked: { flexDirection: 'column', gap: 8 },
    fact: { flex: 1, minWidth: 0, alignItems: 'center' },
    factStacked: { flex: 0, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
    factDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: homeInk.divider },
    factLabel: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    factValue: { fontFamily: theme.font.bodyBold, fontSize: 15, fontVariant: ['tabular-nums'] },
  })
);
