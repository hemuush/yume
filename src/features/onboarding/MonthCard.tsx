import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { CategoryIcon } from '@/components/CategoryIcon';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { withPressed } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';
import { formatMoney } from '@/lib/money';
import { ordinalDay } from './starterMonth';

/** The two rows of the month card: an amount and the day of the month it lands. */
const MONTH_ROWS = [
  { key: 'pay', label: 'Take-home pay', dayWord: 'Paid on the', icon: 'briefcase', tone: 'primary' },
  { key: 'rent', label: 'Rent', dayWord: 'Due on the', icon: 'home', tone: 'expense' },
] as const;
export type MonthRowKey = (typeof MONTH_ROWS)[number]['key'];

/** The day before or after, going round from the 1st to the 31st: a late date is a few taps away, not thirty. */
const stepDay = (day: number, by: 1 | -1) => ((day - 1 + by + 31) % 31) + 1;

/**
 * Pay and rent on one card: each row has its amount (the docked pad types it) and, under it, a ‹ › stepper for the
 * day of the month. What is left is worked out by the page, in one line under the card.
 */
export function MonthCard({
  amounts,
  days,
  onAmount,
  onDay,
}: {
  amounts: Record<MonthRowKey, string>;
  days: Record<MonthRowKey, number>;
  onAmount: (key: MonthRowKey, text: string) => void;
  onDay: (key: MonthRowKey, day: number) => void;
}) {
  const stacked = useStacked();
  return (
    <View style={styles.card}>
      {MONTH_ROWS.map((row, i) => (
        <View key={row.key} style={[styles.row, i > 0 && styles.divider]}>
          <CategoryIcon
            name={row.icon}
            color={row.tone === 'primary' ? theme.colors.primary : theme.colors.expenseText}
            size={17}
            square={36}
          />
          <View style={styles.mid}>
            <View style={[styles.line, stacked && styles.lineStacked]}>
              <Text style={[styles.label, stacked && styles.labelStacked]}>{row.label}</Text>
              <AmountField
                style={[styles.amount, stacked && styles.amountStacked]}
                placeholder={formatMoney(0)}
                placeholderTextColor={theme.colors.textMuted}
                value={amounts[row.key]}
                onChangeText={(v) => onAmount(row.key, v)}
                maxLength={12}
                accessibilityLabel={`${row.label} a month`}
              />
            </View>
            <View style={styles.line}>
              <Text style={styles.sub} accessibilityLiveRegion="polite">
                {row.dayWord} {ordinalDay(days[row.key])}
              </Text>
              {(['Earlier', 'Later'] as const).map((way) => (
                <Pressable
                  key={way}
                  onPress={() => onDay(row.key, stepDay(days[row.key], way === 'Later' ? 1 : -1))}
                  hitSlop={{ top: 4, bottom: 4 }}
                  style={withPressed(styles.step)}
                  accessibilityRole="button"
                  accessibilityLabel={`${way} ${row.key} day`}
                >
                  <Feather
                    name={way === 'Later' ? 'chevron-right' : 'chevron-left'}
                    size={18}
                    color={theme.colors.textSecondary}
                  />
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingTop: 8,
      paddingBottom: 2,
      paddingLeft: 14,
      paddingRight: 8,
      gap: 12,
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    mid: { flex: 1, minWidth: 0 },
    line: { flexDirection: 'row', alignItems: 'center' },
    // Large text: the amount goes under its name, where all of it fits.
    lineStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
    labelStacked: { flex: 0 },
    amountStacked: { width: 'auto', marginRight: 6 },
    label: { flex: 1, fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
    sub: { flex: 1, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    step: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
    amount: {
      width: 104,
      minHeight: 44,
      paddingHorizontal: 10,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceAlt,
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      textAlign: 'right',
    },
  })
);
