import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { parseLocalIsoDate, toLocalIsoDate } from '@/lib/date';
import { dueDateLabel } from '@/lib/dueDate';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { useStacked } from '@/hooks/useStacked';
import { themedValue } from '@/theme/themedStyles';
import { homeTones } from './homeTones';

/**
 * One Upcoming row (loan EMI or recurring rule's next occurrence): the due date as a tile, the title and when, and the
 * amount or Pay at the right. A bill that is close stands on a soft amber slope, a late one on a red one, inset in the
 * card. The row is one button; Pay is where it leads.
 */
export function UpcomingRow({
  icon,
  iconBg,
  iconColor = theme.colors.ink,
  title,
  subtitle,
  amountMinor,
  sign = '',
  onPress,
  urgent,
  soon,
  date,
  dueDate = date,
  actionLabel,
  highlight,
  payInline = false,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  iconBg: string;
  iconColor?: string;
  title: string;
  subtitle: string;
  amountMinor: number;
  sign?: '+' | '-' | '';
  onPress: () => void;
  /** Due today or already overdue: the red "worth a look" tone. */
  urgent?: boolean;
  /** Due within the next few days but not yet today: the amber tone between neutral and urgent. */
  soon?: boolean;
  /** The due date (YYYY-MM-DD): shown as a date tile ("01 OCT") in place of the icon, as Plan does. */
  date?: string;
  /** The due date for the Overdue / Due now chip when the row shows an icon instead of the date tile. */
  dueDate?: string;
  /** An explicit action at the end of the row. Tapping anywhere on the row opens it. */
  actionLabel?: string;
  /** Due soon (pinned): the row stands on its own slope so it is seen before the rest of the week. */
  highlight?: boolean;
  /** A payable bill says its amount beside the due date, leaving Pay as the row's ending. */
  payInline?: boolean;
}) {
  const stacked = useStacked();
  const inline = payInline && !!actionLabel;
  // The true minus sign on screen, as every other amount on Home shows it.
  const money = `${sign === '-' ? '−' : sign}${formatMoney(amountMinor)}`;
  const chip = urgent
    ? dueDate && dueDate < toLocalIsoDate(new Date())
      ? 'Overdue'
      : 'Due now'
    : soon
      ? 'Due soon'
      : undefined;
  const tone = urgent ? styles.bad : soon ? styles.warn : null;
  const slope = highlight ? (urgent ? homeTones.late : homeTones.soon) : null;
  // A bill with a Pay or Review button leads with what it costs, then when ("₹12,455 · Overdue by 400 days"), so the
  // button is the row's only ending. The button already says it is money going out, so the amount carries no minus.
  const when = subtitle || chip;
  return (
    <ScaleButton
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        subtitle || (dueDate ? dueDateLabel(dueDate) : null),
        money,
        chip,
        actionLabel,
      ]
        .filter(Boolean)
        .join(', ')}
      style={[styles.row, slope ? styles.rowOn : null]}
    >
      {slope && (
        <LinearGradient
          colors={slope}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[StyleSheet.absoluteFill, styles.slope]}
        />
      )}
      {date ? (
        <DayTile iso={date} fill={slope ? homeTones.soonTile : homeTones.spent.fill} tone={tone} />
      ) : (
        <View style={[styles.tile, { backgroundColor: urgent ? theme.colors.expenseTint : iconBg }]}>
          <Feather name={icon} size={16} color={urgent ? theme.colors.expense : iconColor} />
        </View>
      )}
      <View style={[styles.line, stacked && styles.lineStacked]}>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          {inline ? (
            <Text style={styles.detail}>
              <Text style={[styles.inlineAmount, sign === '+' && styles.good]}>
                {sign === '+' ? money : formatMoney(amountMinor)}
              </Text>
              {when ? <Text style={[styles.when, tone]}>{` · ${when}`}</Text> : null}
            </Text>
          ) : subtitle ? (
            <Text style={[styles.detail, tone]}>{subtitle}</Text>
          ) : null}
        </View>
        {!inline && (
          <View style={stacked ? null : styles.figure}>
            <Text style={[styles.value, sign === '+' && styles.good]}>{money}</Text>
            {/* Beside Pay the line under the title already says how late, so the status is not said twice. */}
            {chip && <Text style={[styles.detail, tone]}>{chip}</Text>}
          </View>
        )}
      </View>
      {actionLabel && (
        <View style={styles.action}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </View>
      )}
    </ScaleButton>
  );
}

/** The due date as a small tile ("24" over "DEC"). */
function DayTile({ iso, fill, tone }: { iso: string; fill: string; tone: { color: string } | null }) {
  const day = parseLocalIsoDate(iso);
  return (
    <View style={[styles.tile, { backgroundColor: fill }]}>
      <Text style={[styles.day, tone]}>{String(day.getDate()).padStart(2, '0')}</Text>
      <Text style={[styles.month, tone]}>
        {day.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}
      </Text>
    </View>
  );
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    row: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    // The slope sits 4 inside the card; its content keeps the line of the rows without one.
    rowOn: { minHeight: 54, margin: 4, paddingHorizontal: 8 },
    slope: { borderRadius: 11 },
    tile: {
      minWidth: 38,
      minHeight: 38,
      paddingHorizontal: 5,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    day: {
      fontFamily: theme.font.roundedBold,
      fontSize: 15,
      lineHeight: 17,
      color: homeTones.spent.ink,
    },
    month: {
      fontFamily: theme.font.bodyBold,
      fontSize: 10,
      lineHeight: 12,
      letterSpacing: 0.6,
      color: homeTones.spent.ink,
    },
    line: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    lineStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 2 },
    copy: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.home.secondaryText,
    },
    when: { fontFamily: theme.font.bodyMedium },
    inlineAmount: {
      fontFamily: theme.font.bodyBold,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    figure: { alignItems: 'flex-end' },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    warn: { color: theme.colors.warnInk },
    bad: { color: theme.colors.expenseText },
    good: { color: theme.colors.incomeText },
    action: {
      minHeight: 34,
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderRadius: 17,
      backgroundColor: theme.colors.action,
    },
    actionText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
  })
);
