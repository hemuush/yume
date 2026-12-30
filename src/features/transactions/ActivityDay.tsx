import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import ReanimatedAnimated from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { dayMonth, longWeekday, weekdayDayMonth } from '@/lib/dateLabels';
import type { useSwipeDrag } from '@/hooks/useSwipeDrag';
import { TimelineDay } from './TimelineDay';
import { searchDayLabel } from './transactions.helpers';
import type { useListTurn } from './useListTurn';

/** One day of the list: how it is named, and the two layers that move it (the period's turn and the day swipe). */
export function ActivityDay({
  date,
  today,
  yesterday,
  todayDate,
  searching,
  turn,
  dragStyle,
  ...day
}: Omit<ComponentProps<typeof TimelineDay>, 'label' | 'dateLabel' | 'dateInHeading'> & {
  /** YYYY-MM-DD, both. */
  today: string;
  yesterday: string;
  todayDate: Date;
  /** Search results span years, so their days are named by date. */
  searching: boolean;
  turn: ReturnType<typeof useListTurn>;
  dragStyle: ReturnType<typeof useSwipeDrag>['dragStyle'];
}) {
  const isToday = date === today;
  const isYesterday = date === yesterday;
  return (
    <ReanimatedAnimated.View style={turn.listStyle}>
      {/* The swipe’s slide and fade is its own layer, so it never fights the list’s turn fade above. */}
      <ReanimatedAnimated.View style={dragStyle}>
        <TimelineDay
          {...day}
          date={date}
          label={
            isToday
              ? 'Today'
              : isYesterday
                ? 'Yesterday'
                : searching
                  ? searchDayLabel(date, todayDate)
                  : longWeekday(date)
          }
          dateLabel={
            searching && !isToday
              ? `${longWeekday(date)}${date > today ? ' · coming' : ''}`
              : isToday || isYesterday
                ? weekdayDayMonth(date)
                : // Dated ahead: it is listed, but has not happened yet.
                  `${dayMonth(date)}${date > today ? ' · coming' : ''}`
          }
          // Today and yesterday are named alone, as in Home; any other day says its date too.
          dateInHeading={!isToday && !isYesterday}
        />
        <ReanimatedAnimated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }, turn.coverStyle]}
        />
      </ReanimatedAnimated.View>
    </ReanimatedAnimated.View>
  );
}
