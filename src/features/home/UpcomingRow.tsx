import { View, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { DateTile } from '@/components/DateTile';
import { toLocalIsoDate } from '@/lib/date';
import { dueDateLabel } from '@/lib/dueDate';
import { Text } from '@/components/Text';
import { PlanMoneyRow, planRowText } from '@/features/plan/PlanMoneyRow';
import { useAccent } from '@/theme/AccentContext';
import { themeInk } from '@/theme/interactionColors';
import { themedStyles } from '@/theme/themedStyles';

/**
 * One Upcoming row (loan EMI or recurring rule's next occurrence), the same row as Budgets and Goals: the due
 * date as a tile, the title and when, the amount on the right with a status chip when it is late or close.
 * Sits inside the one shared card.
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
  highlight,
  payInline = false,
  extra,
}: {
  title: string;
  subtitle: string;
  amountMinor: number;
  /** The amount's currency, when it isn't the default one. */
  currency?: string;
  sign?: '+' | '-' | '';
  onPress: () => void;
  /** Due today or already overdue: the coral "worth a look" tone. */
  urgent?: boolean;
  /** Due within the next few days but not yet today: the amber tone between neutral and urgent. */
  soon?: boolean;
  /** The due date (YYYY-MM-DD): shown as a date tile ("01 OCT"), as Plan does. */
  date: string;
  /** An explicit action at the end of the row. Tapping anywhere on the row opens it. */
  actionLabel?: string;
  /** Due soon (pinned): the row sits on a pale amber panel so it stands out from the rest of the week. */
  highlight?: boolean;
  /** Home's list: a payable bill says its amount beside the due date, leaving Pay as the row's ending. */
  payInline?: boolean;
  /** A second line under the date: what else the same loan or rule still owes. */
  extra?: string;
}) {
  const { accent } = useAccent();
  const ink = themeInk(accent);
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
  const tone = urgent ? planRowText.bad : soon ? planRowText.warn : null;
  // A bill with a Pay or Review button leads with what it costs, then when ("₹12,455 · Overdue by 400 days"), so the
  // button is the row's only ending. The button already says it is money going out, so the amount carries no minus.
  const when = subtitle || chip;
  const inlineLine = (
    <Text style={planRowText.subtitle}>
      <Text style={[styles.inlineAmount, sign === '+' && planRowText.good]}>
        {sign === '+' ? money : formatMoney(amountMinor, currency)}
      </Text>
      {when ? <Text style={tone}>{` · ${when}`}</Text> : null}
      {extra ? `\n${extra}` : null}
    </Text>
  );
  return (
    <PlanMoneyRow
      icon={<DateTile iso={date} background={theme.colors.home.control} urgent={urgent} soon={soon} />}
      title={title}
      subtitle={
        inline ? (
          inlineLine
        ) : subtitle || extra ? (
          <Text style={planRowText.subtitle}>
            {subtitle ? <Text style={tone}>{subtitle}</Text> : null}
            {extra ? `${subtitle ? '\n' : ''}${extra}` : null}
          </Text>
        ) : undefined
      }
      value={
        inline ? null : <Text style={[planRowText.value, sign === '+' && planRowText.good]}>{money}</Text>
      }
      // Beside Pay the line under the title already says how late, so the status isn't said twice.
      note={chip && !inline ? <Text style={[planRowText.note, tone]}>{chip}</Text> : undefined}
      trailing={
        actionLabel ? (
          <View style={[styles.action, { backgroundColor: ink }]}>
            <Text style={styles.actionText}>{actionLabel}</Text>
          </View>
        ) : undefined
      }
      onPress={onPress}
      highlight={highlight}
      accessibilityLabel={[title, subtitle || dueDateLabel(date), money, chip, extra, actionLabel]
        .filter(Boolean)
        .join(', ')}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    action: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderRadius: theme.radius.pill,
    },
    inlineAmount: {
      fontFamily: theme.font.bodyBold,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    actionText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
  })
);
