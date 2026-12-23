import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { blockFill, reportColor } from '@/lib/categoryTone';
import { shortMonth } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';

const TALLEST = 40;

/** The months before a budget's and its own, as low bars in the category's colour; one past the limit is in red. */
export function BudgetMonths({
  months,
  color,
  limitMinor,
}: {
  months: { month: string; totalMinor: number }[];
  color: string;
  /** Today's limit, which earlier months are read against. */
  limitMinor: number;
}) {
  const peak = Math.max(1, limitMinor, ...months.map((m) => m.totalMinor));
  return (
    <View style={styles.row}>
      {months.map(({ month, totalMinor }, i) => {
        const over = totalMinor > limitMinor;
        const name = shortMonth(`${month}-01`);
        return (
          <View
            key={month}
            style={styles.col}
            accessible
            accessibilityLabel={`${name}, ${formatMoney(totalMinor)}${over ? ', over the limit' : ''}`}
          >
            <View
              style={[
                styles.bar,
                {
                  height: Math.max(4, (totalMinor / peak) * TALLEST),
                  backgroundColor:
                    i === months.length - 1
                      ? reportColor(color)
                      : (blockFill(color) ?? theme.colors.home.control),
                },
              ]}
            />
            <Text style={styles.name}>{name}</Text>
            <Text style={[styles.amount, over && styles.over]} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(totalMinor)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 6, marginBottom: 10 },
    col: { flex: 1, minWidth: 0, alignItems: 'center' },
    bar: { alignSelf: 'stretch', borderTopLeftRadius: 8, borderTopRightRadius: 8, marginBottom: 4 },
    name: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    over: { color: theme.colors.expenseText },
  })
);
