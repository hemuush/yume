import { StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { addDaysToIsoDate, addMonthsToIsoDate } from '@/lib/date';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';
import { ActivityCalendar } from './ActivityCalendar';
import { ActivityPager } from './ActivityPager';
import { ActivityScopeHandle } from './ActivityScopeHandle';
import { ActivityWeekStrip, stripDaysOf, weekFacts, weekFactsLine, type StripDay } from './ActivityWeekStrip';
import type { SpendBar } from './spendChart';

const NO_DAYS: ReadonlyMap<string, number> = new Map();

const monthEndOf = (monthStart: string) => addDaysToIsoDate(addMonthsToIsoDate(monthStart, 1), -1);
const weekDays = (start: string, today: string): StripDay[] =>
  Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToIsoDate(start, i);
    return { key, totalMinor: 0, future: key > today, today: key === today };
  });

/**
 * Activity's picture of the period, as a pager that follows the finger: the month as a calendar or the week as a strip,
 * with the period before and after beside it. The bar under it swaps month and week, and a week's facts sit in one line.
 */
export function ActivityPicture({
  scope,
  periodKey,
  fromDate,
  toDate,
  today,
  daily,
  bars,
  selected,
  hideAmounts,
  billDays,
  onSelect,
  onStep,
  canForward,
  onScope,
}: {
  scope: 'week' | 'month';
  periodKey: string;
  fromDate: string;
  toDate: string;
  today: string;
  daily: ReadonlyMap<string, number>;
  /** The week's seven day bars (a month does not use them). */
  bars: SpendBar[];
  selected: string | null;
  hideAmounts: boolean;
  billDays?: ReadonlySet<string>;
  onSelect: (date: string) => void;
  onStep: (direction: -1 | 1) => void;
  canForward: boolean;
  onScope: (scope: 'week' | 'month') => void;
}) {
  const month = scope === 'month';
  const side = (offset: -1 | 1) => {
    if (month) {
      const start = addMonthsToIsoDate(fromDate, offset);
      return (
        <ActivityCalendar
          monthStart={start}
          monthEnd={monthEndOf(start)}
          daily={NO_DAYS}
          today={today}
          selected={null}
          hideAmounts
          inert
          onSelect={() => undefined}
        />
      );
    }
    return (
      <ActivityWeekStrip
        days={weekDays(addDaysToIsoDate(fromDate, offset * 7), today)}
        selected={null}
        hideAmounts
        inert
        onSelect={() => undefined}
      />
    );
  };
  return (
    <>
      <ActivityPager
        periodKey={periodKey}
        canBack
        canForward={canForward}
        onStep={onStep}
        before={side(-1)}
        after={side(1)}
      >
        {month ? (
          <ActivityCalendar
            monthStart={fromDate}
            monthEnd={toDate}
            daily={daily}
            today={today}
            selected={selected}
            billDays={billDays}
            hideAmounts={hideAmounts}
            onSelect={onSelect}
          />
        ) : (
          <ActivityWeekStrip
            days={stripDaysOf(bars)}
            selected={selected}
            hideAmounts={hideAmounts}
            onSelect={onSelect}
          />
        )}
      </ActivityPager>
      <Text style={styles.hint} numberOfLines={2}>
        {month
          ? 'Swipe for another month · drag the bar up for the week'
          : hideAmounts
            ? 'Swipe for another week · drag the bar down for the month'
            : weekFactsLine(weekFacts(bars))}
      </Text>
      <ActivityScopeHandle scope={scope} onScope={onScope} />
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hint: {
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 12,
      paddingTop: 4,
      color: homeInk.faint,
    },
  })
);
