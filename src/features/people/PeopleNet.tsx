import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { SCREEN } from '@/components/screenStyles';

/**
 * What Friends & Family leads with: what the open balances come to, said in plain words, and under it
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
      accessible
      accessibilityLabel={`${label}, ${figure}. Owed to you ${formatMoney(owedToYouMinor)} by ${count(owedCount)}. You owe ${formatMoney(youOweMinor)} to ${count(oweCount)}.`}
    >
      <FigureBlock label={label} figure={figure} />
      <View style={[styles.sides, stacked && styles.sidesStacked]}>
        {sides.map((side, i) => (
          <View
            key={side.label}
            style={[styles.side, stacked ? styles.sideStacked : i > 0 && styles.sideNext]}
          >
            <Text style={styles.sideLabel}>{side.label}</Text>
            <Text
              style={[styles.sideFigure, { color: side.color }]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            >
              {formatMoney(side.minor)}
            </Text>
            <Text style={styles.sideSub}>{side.sub}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sides: { flexDirection: 'row', marginHorizontal: SCREEN.gutter, marginTop: 12 },
    sidesStacked: { flexDirection: 'column', gap: 8 },
    side: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 4 },
    sideStacked: { flex: 0 },
    // A fine upright rule between the two sides.
    sideNext: { borderLeftWidth: 1, borderLeftColor: theme.colors.divider },
    sideLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 15,
      letterSpacing: 1,
      textTransform: 'uppercase',
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
    sideFigure: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 23,
      fontVariant: ['tabular-nums'],
    },
    sideSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
  })
);
