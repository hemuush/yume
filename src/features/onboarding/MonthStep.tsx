import { Pressable, ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { CategoryIcon } from '@/components/CategoryIcon';
import { SummaryGradient, summaryInk } from '@/components/SummaryGradient';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { ordinalDay } from './starterMonth';

/** The two rows of the month step: an amount and the day of the month it lands. */
export const MONTH_ROWS = [
  { key: 'pay', label: 'Take-home pay', dayWord: 'Paid on the', icon: 'briefcase' },
  { key: 'rent', label: 'Rent', dayWord: 'Due on the', icon: 'home' },
] as const;
export type MonthRowKey = (typeof MONTH_ROWS)[number]['key'];

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
// A month is read as 30 days for the "about ₹X a day" line; Home works it out from the days actually left.
const DAYS_IN_A_MONTH = 30;

const money = (minor: number) => formatMoney(minor).replace(/^-/, '−');

/**
 * Onboarding's last step: pay and rent as two cards (a big amount, then the day picked from a strip of days), and
 * under them the result on Home's own sky, live as it is typed: what is left after rent, and about how much a day.
 */
export function MonthStep({
  scrollProps,
  amounts,
  days,
  payMinor,
  rentMinor,
  error,
  onAmount,
  onDay,
}: {
  scrollProps: ScrollViewProps;
  amounts: Record<MonthRowKey, string>;
  days: Record<MonthRowKey, number>;
  payMinor: number;
  rentMinor: number;
  error: string | null;
  onAmount: (key: MonthRowKey, text: string) => void;
  onDay: (key: MonthRowKey, day: number) => void;
}) {
  const leftMinor = payMinor - rentMinor;
  const perDay = Math.round(leftMinor / DAYS_IN_A_MONTH / 100) * 100;
  const when = [
    payMinor > 0 && `pay on the ${ordinalDay(days.pay)}`,
    rentMinor > 0 && `rent on the ${ordinalDay(days.rent)}`,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <ScrollView
      {...scrollProps}
      style={styles.scroll}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {MONTH_ROWS.map((row) => (
        <View key={row.key} style={styles.card}>
          <View style={styles.head}>
            <CategoryIcon name={row.icon} color={theme.colors.primary} size={15} square={30} />
            <Text style={styles.label}>{row.label}</Text>
          </View>
          <View style={styles.amountRow}>
            <Text style={styles.rupee}>₹</Text>
            {/* AmountField wraps its input in a plain view; this one gives the row’s spare width to it. */}
            <View style={styles.amountBox}>
              <AmountField
                style={styles.amount}
                placeholder="0"
                placeholderTextColor={theme.colors.textMuted}
                value={amounts[row.key]}
                onChangeText={(v) => onAmount(row.key, v)}
                maxLength={12}
                accessibilityLabel={`${row.label} a month`}
              />
            </View>
            <Text style={styles.perMonth}>a month</Text>
          </View>
          <Text style={styles.dayWord}>
            {row.dayWord} <Text style={styles.dayWordStrong}>{ordinalDay(days[row.key])}</Text>
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.days}
            keyboardShouldPersistTaps="handled"
          >
            {DAYS.map((day) => {
              const on = days[row.key] === day;
              return (
                <Pressable
                  key={day}
                  onPress={() => onDay(row.key, day)}
                  hitSlop={{ top: 5, bottom: 5 }}
                  style={({ pressed }) => [
                    styles.day,
                    on && styles.dayOn,
                    pressed && !on && styles.dayPressed,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${row.label} on the ${ordinalDay(day)}`}
                >
                  <Text style={[styles.dayText, on && styles.dayTextOn]}>{day}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ))}

      <View style={styles.result} accessibilityLiveRegion="polite">
        <SummaryGradient />
        {payMinor > 0 ? (
          <>
            <Text style={styles.resultLabel}>{rentMinor > 0 ? 'Left after rent' : 'To plan with'}</Text>
            <Text style={[styles.resultFigure, leftMinor < 0 && styles.resultShort]}>
              {money(leftMinor)}
              <Text style={styles.resultUnit}> a month</Text>
            </Text>
            <Text style={styles.resultSub}>
              {leftMinor < 0
                ? 'Rent is more than pay. You can fix either later.'
                : `About ${money(perDay)} a day · ${when}`}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.resultLabel}>Left after bills</Text>
            <Text style={styles.resultPrompt}>Add your pay to see what is yours to spend each month.</Text>
          </>
        )}
      </View>

      <Text style={styles.note}>
        Both ask before they’re saved each month. Add EMIs and other bills in Plan.
      </Text>
      {error && <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    scroll: { flexGrow: 0, flexShrink: 1, marginTop: 14, alignSelf: 'stretch' },
    list: { gap: 8, paddingBottom: 4 },
    card: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      paddingTop: 12,
      paddingBottom: 10,
      overflow: 'hidden',
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
    label: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    amountRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginTop: 4 },
    rupee: {
      fontFamily: theme.font.roundedBold,
      fontSize: 24,
      color: theme.colors.textPrimary,
      marginRight: 2,
    },
    amountBox: { flex: 1, minWidth: 0 },
    amount: {
      width: '100%',
      minHeight: 44,
      paddingVertical: 4,
      fontFamily: theme.font.roundedBold,
      fontSize: 26,
      color: theme.colors.textPrimary,
    },
    perMonth: { flexShrink: 0, fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    dayWord: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      paddingHorizontal: 14,
      marginTop: 2,
      marginBottom: 6,
    },
    dayWordStrong: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    days: { gap: 6, paddingHorizontal: 12 },
    day: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surfaceAlt,
    },
    dayOn: { backgroundColor: theme.colors.action },
    dayPressed: { backgroundColor: theme.colors.home.pressed },
    dayText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    dayTextOn: { fontFamily: theme.font.bodyBold, color: theme.colors.onInk },
    result: {
      borderRadius: theme.radius.xl2,
      paddingHorizontal: 16,
      paddingVertical: 14,
      overflow: 'hidden',
      backgroundColor: summaryInk.background,
      gap: 2,
    },
    resultLabel: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: summaryInk.secondary },
    resultFigure: {
      fontFamily: theme.font.roundedBold,
      fontSize: 28,
      lineHeight: 34,
      color: summaryInk.text,
    },
    resultShort: { color: summaryInk.negative },
    resultUnit: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: summaryInk.secondary },
    resultSub: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: summaryInk.secondary },
    resultPrompt: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 14,
      lineHeight: 20,
      color: summaryInk.text,
      marginTop: 2,
    },
    note: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    error: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: theme.colors.expenseText,
      textAlign: 'center',
    },
  })
);
