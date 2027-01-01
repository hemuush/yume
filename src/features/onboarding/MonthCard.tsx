import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { CategoryIcon } from '@/components/CategoryIcon';
import { HEADER } from '@/components/headerMetrics';
import { ROW_GAP } from '@/components/rowMetrics';
import { screenStyles as h, tile } from '@/components/screenStyles';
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
  const dayStep = (key: MonthRowKey, way: 'Earlier' | 'Later') => (
    <Pressable
      onPress={() => onDay(key, stepDay(days[key], way === 'Later' ? 1 : -1))}
      hitSlop={{ top: 4, bottom: 4 }}
      style={withPressed(styles.step)}
      accessibilityRole="button"
      accessibilityLabel={`${way} ${key} day`}
    >
      <Feather
        name={way === 'Later' ? 'chevron-right' : 'chevron-left'}
        size={18}
        color={theme.colors.textPrimary}
      />
    </Pressable>
  );
  return (
    <View style={styles.card}>
      {MONTH_ROWS.map((row, i) => (
        <View key={row.key} style={styles.row}>
          {i > 0 && <View style={h.rowRule} />}
          <CategoryIcon
            name={row.icon}
            color={row.tone === 'primary' ? theme.colors.primary : theme.colors.expenseText}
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
            <View style={styles.dayLine}>
              {dayStep(row.key, 'Earlier')}
              <Text style={styles.sub} accessibilityLiveRegion="polite">
                {row.dayWord} {ordinalDay(days[row.key])}
              </Text>
              {dayStep(row.key, 'Later')}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: tile(),
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingTop: 10,
      paddingBottom: 12,
      columnGap: ROW_GAP,
    },
    mid: { flex: 1, minWidth: 0 },
    line: { flexDirection: 'row', alignItems: 'center' },
    // Large text: the amount goes under its name, where all of it fits.
    lineStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
    labelStacked: { flex: 0 },
    amountStacked: { width: 'auto', marginRight: 0 },
    label: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: theme.colors.textPrimary },
    // ‹ Paid on the 1st ›: the words sit between the two steps.
    dayLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, maxWidth: 260 },
    sub: {
      flex: 1,
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    step: {
      width: HEADER.disc,
      height: HEADER.disc,
      borderRadius: HEADER.disc / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
    },
    amount: {
      width: 104,
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.background,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      textAlign: 'right',
    },
  })
);
