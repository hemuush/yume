import { View, StyleSheet } from 'react-native';
import { formatMoney } from '@/lib/money';
import { ScaleButton } from '@/components/ScaleButton';
import { screenStyles } from '@/components/screenStyles';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonth } from '@/lib/dateLabels';
import { dueDateLabel } from '@/lib/dueDate';
import { Text } from '@/components/Text';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { theme } from '@/constants/theme';
import { HomeMark } from './HomeMark';
import { homeRow } from './homeRow';

/**
 * One Upcoming row (loan EMI, card bill or a recurring rule's next occurrence): its badge, the title over when it is
 * due, the amount at the right, and a soft Pay or Review where there is something to do. The whole row is the button.
 */
export function UpcomingRow({
  title,
  subtitle,
  amountMinor,
  currency,
  sign = '',
  onPress,
  urgent,
  soon,
  date,
  actionLabel,
  payInline = false,
  extra,
  icon,
}: {
  title: string;
  /** When it is due, in words; empty when the row above already said it, and the date alone stands. */
  subtitle: string;
  amountMinor: number;
  /** The amount's currency, when it isn't the default one. */
  currency?: string;
  sign?: '+' | '-' | '';
  onPress: () => void;
  /** Due today or already overdue: in red. */
  urgent?: boolean;
  /** Due within the next few days but not yet today: in amber. */
  soon?: boolean;
  /** The due date (YYYY-MM-DD), said after the words. */
  date: string;
  /** An explicit action at the end of the row. Tapping anywhere on the row opens it. */
  actionLabel?: string;
  /** Home's list: beside the action the amount carries no minus and the status is not said twice. */
  payInline?: boolean;
  /** A second line under the date: what else the same loan or rule still owes. */
  extra?: string;
  /** What kind of payment it is; a calendar when nothing better is known. */
  icon?: string;
}) {
  const stacked = useStacked();
  const inline = payInline && !!actionLabel;
  // The true minus sign on screen, as every other amount on Home shows it.
  const money = `${sign === '-' ? '−' : sign}${formatMoney(amountMinor, currency)}`;
  const chip = urgent
    ? date < toLocalIsoDate(new Date())
      ? 'Overdue'
      : 'Due now'
    : soon
      ? 'Due soon'
      : undefined;
  const tone = urgent ? homeRow.bad : soon ? homeRow.warn : null;
  const when = subtitle || (inline ? chip : undefined);
  // The button already says it is money going out, so the amount beside it carries no minus.
  const amount = (
    <View style={[styles.figure, stacked && styles.figureStacked]}>
      <Text
        style={[homeRow.amount, styles.amount, stacked && styles.amountStacked, sign === '+' && homeRow.good]}
      >
        {inline && sign !== '+' ? formatMoney(amountMinor, currency) : money}
      </Text>
      {chip && !inline ? <Text style={[homeRow.sub, tone]}>{chip}</Text> : null}
    </View>
  );
  return (
    <ScaleButton
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle || dueDateLabel(date), money, chip, extra, actionLabel]
        .filter(Boolean)
        .join(', ')}
      style={homeRow.row}
    >
      <HomeMark name={icon ?? 'calendar-clock'} tone={urgent ? 'bad' : soon ? 'warn' : 'plain'} round />
      <View style={homeRow.copy}>
        <Text style={homeRow.title}>{title}</Text>
        <View style={styles.whenLine}>
          {when && tone ? (
            <View style={[styles.chip, urgent ? styles.chipBad : styles.chipWarn]}>
              <Text style={[homeRow.sub, styles.chipText, tone]}>{when}</Text>
            </View>
          ) : null}
          <Text style={homeRow.sub}>
            {when && !tone ? <Text>{when}</Text> : null}
            {`${when && !tone ? ' · ' : ''}${dayMonth(date)}`}
          </Text>
        </View>
        {extra ? <Text style={homeRow.sub}>{extra}</Text> : null}
        {stacked && amount}
      </View>
      {!stacked && amount}
      {actionLabel ? (
        <View style={[screenStyles.pill, actionLabel === 'Pay' && styles.pay]}>
          <Text style={[screenStyles.pillText, actionLabel === 'Pay' && styles.payText]}>{actionLabel}</Text>
        </View>
      ) : null}
    </ScaleButton>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // The names give way before the amount does, but never to nothing.
    figure: { flexShrink: 0, maxWidth: '45%', alignItems: 'flex-end' },
    figureStacked: { maxWidth: '100%', alignItems: 'flex-start' },
    amount: { maxWidth: '100%' },
    amountStacked: { textAlign: 'left' },
    whenLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 6,
      rowGap: 2,
      marginTop: 2,
    },
    chip: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: theme.radius.pill },
    chipWarn: { backgroundColor: theme.colors.goldTint },
    chipBad: { backgroundColor: theme.colors.expenseTint },
    chipText: { fontFamily: theme.font.bodyMedium },
    pay: { backgroundColor: theme.colors.link },
    payText: { fontFamily: theme.font.bodyBold, color: theme.colors.surface },
  })
);
