import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { homeInk as summaryInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';

/** How far past its share today must be before it is shown in the warning colour. */
const OVER_ALARM_SHARE = 0.1;

/**
 * Today against its share of what is free, where there is no daily goal. A few rupees past the share is "over pace" in
 * words, but not an alarm: red is for a day more than a tenth over, so ₹9 over a ₹4,111 day does not shout.
 */
export function todayPace(spentMinor: number, budgetMinor: number) {
  const spent = Math.max(0, spentMinor);
  const remainingMinor = budgetMinor - spent;
  const over = remainingMinor < 0;
  return {
    spentMinor: spent,
    remainingMinor,
    share: budgetMinor > 0 ? Math.min(1, spent / budgetMinor) : spent > 0 ? 1 : 0,
    over,
    alarm: over && -remainingMinor > budgetMinor * OVER_ALARM_SHARE,
  };
}

/**
 * What can be spent a day from here on, under the main figure. It is an estimate,
 * separate from the user's daily spending goal. Current month only.
 */
export function AllowanceTile({
  perDayMinor,
  daysLeft,
  todaySpentMinor = null,
  todayBudgetMinor,
}: {
  perDayMinor: number | null;
  daysLeft: number;
  /** What went out today: shown against the daily figure, so the day can be read at a glance. */
  todaySpentMinor?: number | null;
  /**
   * Today's own share: what was free this morning over the days left counting today. Today is set against this,
   * not against `perDayMinor`, which is what is left over the days after today, once today's spend is already out of it.
   */
  todayBudgetMinor?: number | null;
}) {
  const days = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
  const showToday = todaySpentMinor != null;
  const {
    spentMinor: spentToday,
    remainingMinor: remainingToday,
    share,
    over,
    alarm,
  } = todayPace(todaySpentMinor ?? 0, todayBudgetMinor ?? perDayMinor ?? 0);
  const todayStatus = over
    ? `${formatMoney(-remainingToday)} over pace`
    : `${formatMoney(remainingToday)} left today`;
  return (
    <View
      style={styles.tile}
      accessible
      accessibilityLabel={[
        showToday ? `${todayStatus}. Today ${formatMoney(spentToday)} spent` : null,
        perDayMinor != null ? `${days} left, about ${formatMoney(perDayMinor)} a day` : null,
      ]
        .filter(Boolean)
        .join('. ')}
    >
      {showToday && (
        <View style={styles.today}>
          <View style={styles.todayRow}>
            <Text style={[styles.perDay, alarm && styles.todayOver]}>{todayStatus}</Text>
            <Text style={styles.todayText}>{formatMoney(spentToday)} spent</Text>
          </View>
          <View style={styles.track}>
            {share > 0 && <View style={[styles.fill, alarm && styles.fillOver, { flex: share }]} />}
            <View style={{ flex: 1 - share }} />
          </View>
        </View>
      )}
      {perDayMinor != null && (
        <Text style={styles.text}>
          About{' '}
          <Text style={showToday ? styles.perDayInline : styles.perDay}>
            {formatMoney(perDayMinor)} a day
          </Text>{' '}
          for {days}
        </Text>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      alignSelf: 'stretch',
      flexShrink: 1,
      // On the page between two cards: clear of the one above, and in line with the text inside the one below.
      paddingTop: 8,
      paddingBottom: 2,
      paddingHorizontal: 12,
      gap: 4,
    },
    today: { gap: 4 },
    todayRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
      rowGap: 2,
    },
    todayOver: { fontFamily: theme.font.bodyMedium, color: summaryInk.negative },
    track: {
      flexDirection: 'row',
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: summaryInk.rest,
    },
    fill: { borderRadius: 2, backgroundColor: summaryInk.text },
    fillOver: { backgroundColor: summaryInk.negative },
    todayText: { fontFamily: theme.font.body, fontSize: 13, color: summaryInk.secondary },
    text: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      color: summaryInk.secondary,
    },
    // Beside today's status the daily figure keeps the caption's size but leads it: it is the number to act on.
    perDayInline: {
      fontFamily: theme.font.bodyMedium,
      color: summaryInk.text,
      fontVariant: ['tabular-nums'],
    },
    // The figure to act on each day: second only to the headline, not the same small size as its caption.
    perDay: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: summaryInk.text,
      fontVariant: ['tabular-nums'],
    },
  })
);
