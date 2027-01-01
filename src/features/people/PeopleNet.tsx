import { StyleSheet, View } from 'react-native';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { FigureBlock } from '@/features/shared/FigureBlock';
import { FigureFacts } from '@/features/shared/FigureFacts';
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
  const count = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
  const label =
    netMinor > 0 ? 'Overall, you get back' : netMinor < 0 ? 'Overall, you owe' : 'Overall, you are even';
  const figure = formatMoney(Math.abs(netMinor));
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${figure}. Owed to you ${formatMoney(owedToYouMinor)} by ${count(owedCount)}. You owe ${formatMoney(youOweMinor)} to ${count(oweCount)}.`}
    >
      <FigureBlock label={label} figure={figure} />
      <FigureFacts
        style={styles.sides}
        facts={[
          {
            label: 'Owed to you',
            value: formatMoney(owedToYouMinor),
            color: theme.colors.incomeText,
            sub: `from ${count(owedCount)}`,
          },
          {
            label: 'You owe',
            value: formatMoney(youOweMinor),
            color: theme.colors.expenseText,
            sub: `to ${count(oweCount)}`,
          },
        ]}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({ sides: { marginHorizontal: SCREEN.gutter, marginTop: 12 } })
);
