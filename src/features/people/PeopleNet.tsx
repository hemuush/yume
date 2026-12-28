import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/theme/ink';
import { SCREEN } from '@/components/screenStyles';

/**
 * Friends & Family’s first card: what the open balances come to, said in plain words on the sky wash, and under it
 * the two sides with how many people each covers.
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
  const count = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
  const label =
    netMinor > 0 ? 'Overall, you get back' : netMinor < 0 ? 'Overall, you owe' : 'Overall, you are even';
  const figure = formatMoney(Math.abs(netMinor));
  const sides = [
    {
      label: 'Owed to you',
      minor: owedToYouMinor,
      color: theme.colors.incomeText,
      sub: `from ${count(owedCount)}`,
    },
    { label: 'You owe', minor: youOweMinor, color: theme.colors.expenseText, sub: `to ${count(oweCount)}` },
  ];
  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${label}, ${figure}. Owed to you ${formatMoney(owedToYouMinor)} by ${count(owedCount)}. You owe ${formatMoney(youOweMinor)} to ${count(oweCount)}.`}
    >
      <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.lead}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.figure} numberOfLines={stacked ? undefined : 1} adjustsFontSizeToFit={!stacked}>
          {figure}
        </Text>
      </LinearGradient>
      <View style={[styles.sides, stacked && styles.sidesStacked]}>
        {sides.map((side, i) => (
          <View
            key={side.label}
            style={[styles.side, stacked && styles.sideStacked, i > 0 && !stacked && styles.sideLine]}
          >
            <Text style={styles.sideLabel}>{side.label}</Text>
            <Text
              style={[styles.sideFigure, { color: side.color }]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            >
              {formatMoney(side.minor)}
            </Text>
            <Text style={styles.sideLabel}>{side.sub}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      overflow: 'hidden',
      ...theme.shadow.card,
    },
    lead: { paddingHorizontal: SCREEN.rowInset, paddingVertical: 14 },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.8,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    sides: {
      flexDirection: 'row',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.home.edge,
    },
    sidesStacked: { flexDirection: 'column' },
    side: { flex: 1, minWidth: 0, paddingHorizontal: SCREEN.rowInset, paddingVertical: 10 },
    sideStacked: { flex: 0 },
    sideLine: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.home.edge },
    sideLabel: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    sideFigure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 24,
      fontVariant: ['tabular-nums'],
    },
  })
);
