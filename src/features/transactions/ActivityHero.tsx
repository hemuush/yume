import { useState } from 'react';
import { Collapsible } from '@/components/Collapsible';
import { View, Pressable, StyleSheet } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { homeInk } from '@/theme/ink';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { usePeriodSlide } from './usePeriodSlide';

/**
 * Activity's top, straight on the page: what was spent in the period as one figure, how it compares with the period
 * before, and (children) the calendar or the week's columns. Only the figures glide in. The calendar already follows the
 * finger. Insights is in the header.
 */
export function ActivityHero({
  periodKey,
  direction,
  spentMinor,
  expenseChangeMinor,
  entryCount,
  compareLabel,
  viewScope,
  current,
  narrowedTo,
  calendarOpen = false,
  onToggleCalendar,
  selectedDateLabel,
  children,
}: {
  periodKey: string;
  /** The step that led here (+1 forward, -1 back, 0 for a picked period): which way the figures glide in. */
  direction: -1 | 0 | 1;
  spentMinor: number;
  /** This period's spend less the comparison period's; null when there is nothing to compare. */
  expenseChangeMinor: number | null;
  entryCount?: number;
  /** What the change compares with: "last week", "October"… */
  compareLabel: string;
  viewScope: 'week' | 'month';
  /** The period shown is this week or month. */
  current: boolean;
  /** The category the list is narrowed to; the figure then counts only that, and the comparison steps aside. */
  narrowedTo: string | null;
  calendarOpen?: boolean;
  onToggleCalendar?: () => void;
  selectedDateLabel?: string;
  children?: React.ReactNode;
}) {
  const slideStyle = usePeriodSlide(periodKey, direction);
  // A finger is on the calendar toggle: build the month now, so it glides open with the tap.
  const [warm, setWarm] = useState(false);
  // The day bar below the card names the picked day, so this does not say it a second time.
  const calendarAction = calendarOpen ? 'Hide calendar' : selectedDateLabel ? 'Change day' : 'Choose a day';
  // The period bar right above already says "This week", so the figure's word only says what is counted.
  const word = narrowedTo
    ? narrowedTo === 'matching entries'
      ? 'spent in matching entries'
      : `spent on ${narrowedTo}`
    : 'spent';
  const change = narrowedTo ? null : expenseChangeMinor;
  const more = change != null && change > 0;
  return (
    <View style={styles.hero}>
      <View>
        <ReanimatedAnimated.View style={[styles.metrics, slideStyle]}>
          <CountUpAmount
            minor={spentMinor}
            style={styles.figure}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          />
          <Text style={styles.kicker}>{word}</Text>
        </ReanimatedAnimated.View>
        {change != null && change !== 0 ? (
          <Text style={styles.changeText}>
            <Text style={[styles.changeAmount, { color: more ? homeInk.negative : homeInk.positive }]}>
              {formatMoney(Math.abs(change))} {more ? 'more' : 'less'}
            </Text>{' '}
            than {compareLabel}
          </Text>
        ) : entryCount != null ? (
          <Text style={styles.changeText}>
            {entryCount} {entryCount === 1 ? 'entry' : 'entries'}
          </Text>
        ) : null}
      </View>
      {children && viewScope === 'month' && onToggleCalendar && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={calendarAction}
          accessibilityState={{ expanded: calendarOpen }}
          onPressIn={() => setWarm(true)}
          onPress={onToggleCalendar}
          style={withPressed(styles.calendarToggle)}
        >
          <Feather name="calendar" size={16} color={homeInk.link} />
          <Text style={styles.toggleText}>{calendarAction}</Text>
          <Feather name={calendarOpen ? 'chevron-up' : 'chevron-down'} size={16} color={homeInk.link} />
        </Pressable>
      )}
      {children &&
        (viewScope === 'week' ? (
          <View style={styles.weekChart}>{children}</View>
        ) : (
          <Collapsible open={calendarOpen} warm={warm} estimate={300}>
            {() => <View style={styles.calendar}>{children}</View>}
          </Collapsible>
        ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
    },
    weekChart: { marginTop: 12 },
    calendar: { marginTop: 4 },
    calendarToggle: {
      marginTop: 8,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    toggleText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 14, color: homeInk.link },
    metrics: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
    kicker: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 17,
      color: homeInk.secondary,
    },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 34,
      lineHeight: 40,
      letterSpacing: -1.2,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
    changeText: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: homeInk.secondary,
      lineHeight: 18,
    },
    changeAmount: {
      fontFamily: theme.font.bodyBold,
      fontVariant: ['tabular-nums'],
    },
  })
);
