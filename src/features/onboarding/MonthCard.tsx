import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { CategoryIcon } from '@/components/CategoryIcon';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { withPressed } from '@/lib/pressed';
import { ordinalDay } from './starterMonth';

/** The two rows of the month card: an amount and the day of the month it lands. */
export const MONTH_ROWS = [
  { key: 'pay', label: 'Take-home pay', dayWord: 'paid on the', icon: 'briefcase', tone: 'primary' },
  { key: 'rent', label: 'Rent', dayWord: 'due on the', icon: 'home', tone: 'expense' },
] as const;
export type MonthRowKey = (typeof MONTH_ROWS)[number]['key'];

/**
 * Pay and rent on one card: each row has its amount (the docked pad types it) and a ‹ › stepper for the day of
 * the month. What is left is worked out by the page, in one line under the card.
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
            <Text style={styles.label}>{row.label}</Text>
            <Text style={styles.sub}>
              {row.dayWord} {ordinalDay(days[row.key])}
            </Text>
          </View>
          <Pressable
            onPress={() => onDay(row.key, Math.max(1, days[row.key] - 1))}
            style={withPressed(styles.step)}
            accessibilityRole="button"
            accessibilityLabel={`Earlier ${row.key} day`}
          >
            <Feather name="chevron-left" size={16} color={theme.colors.textSecondary} />
          </Pressable>
          <Pressable
            onPress={() => onDay(row.key, Math.min(31, days[row.key] + 1))}
            style={withPressed(styles.step)}
            accessibilityRole="button"
            accessibilityLabel={`Later ${row.key} day`}
          >
            <Feather name="chevron-right" size={16} color={theme.colors.textSecondary} />
          </Pressable>
          <AmountField
            style={styles.amount}
            placeholder="₹0"
            placeholderTextColor={theme.colors.textMuted}
            value={amounts[row.key]}
            onChangeText={(v) => onAmount(row.key, v)}
            maxLength={12}
            accessibilityLabel={`${row.label} a month`}
          />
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
      minHeight: 64,
      paddingVertical: 6,
      paddingLeft: 14,
      paddingRight: 8,
      gap: 6,
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    mid: { flex: 1, minWidth: 0, marginLeft: 6 },
    label: { fontFamily: theme.font.bodyBold, fontSize: 14, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    step: { width: 34, height: 44, alignItems: 'center', justifyContent: 'center' },
    amount: {
      width: 104,
      minHeight: 44,
      paddingHorizontal: 10,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceAlt,
      fontFamily: theme.font.bodyBold,
      fontSize: 14,
      color: theme.colors.textPrimary,
      textAlign: 'right',
    },
  })
);
