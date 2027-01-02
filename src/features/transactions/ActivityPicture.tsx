import { memo } from 'react';
import { addDaysToIsoDate, addMonthsToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { ActivityCalendar } from './ActivityCalendar';
import { ActivityPager } from './ActivityPager';
import { ActivityWeekStrip, stripDaysOf } from './ActivityWeekStrip';
import { stepWeekAnchor, weekContaining } from './transactions.helpers';
import { buildWeekSpendBars, type SpendBar } from './spendChart';

const NO_DAYS: ReadonlyMap<string, number> = new Map();

const monthEndOf = (monthStart: string) => addDaysToIsoDate(addMonthsToIsoDate(monthStart, 1), -1);
/**
 * Activity's picture of the period, as a pager that follows the finger: the month as a calendar or the week as a strip,
 * with the period before and after beside it. Month and week are swapped by the toggle in the period bar.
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
  compact = false,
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
  /** A week's strip beside the figure: shorter capsules and one-letter day names. */
  compact?: boolean;
}) {
  const month = scope === 'month';
  return (
    <ActivityPager
      periodKey={periodKey}
      canBack
      canForward={canForward}
      onStep={onStep}
      before={
        <AdjacentPeriod month={month} fromDate={fromDate} today={today} offset={-1} compact={compact} />
      }
      after={
        canForward ? (
          <AdjacentPeriod month={month} fromDate={fromDate} today={today} offset={1} compact={compact} />
        ) : null
      }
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
          days={stripDaysOf(bars, daily)}
          selected={selected}
          hideAmounts={hideAmounts}
          onSelect={onSelect}
          compact={compact}
        />
      )}
    </ActivityPager>
  );
}

const AdjacentPeriod = memo(function AdjacentPeriod({
  month,
  fromDate,
  today,
  offset,
  compact,
}: {
  month: boolean;
  fromDate: string;
  today: string;
  offset: -1 | 1;
  compact: boolean;
}) {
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
  // Past the week either way: where the period may be stepped to is the pager's to say, not today's date.
  const beyond = parseLocalIsoDate(addDaysToIsoDate(fromDate, 14));
  const adjacent = stepWeekAnchor(parseLocalIsoDate(fromDate), offset, beyond);
  return (
    <ActivityWeekStrip
      days={stripDaysOf(buildWeekSpendBars([], weekContaining(adjacent), today))}
      selected={null}
      hideAmounts
      inert
      compact={compact}
      onSelect={() => undefined}
    />
  );
});
