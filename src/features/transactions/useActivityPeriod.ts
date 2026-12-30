import { useCallback, useMemo, useState } from 'react';
import { addDaysToIsoDate, parseLocalIsoDate, toLocalIsoDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { stepWeekAnchor, weekContaining } from './transactions.helpers';

/**
 * Which week or month Activity asks for, and every way to change it: the chevrons and the swipes (`stepBack`,
 * `stepForward`), Week | Month (`changeScope`), the picker (`pickMonth`, `pickWeek`) and the way back to today.
 * `direction` is the side the next period comes in from: 0 (crossfade) unless it was a one-step move, as a picked
 * month or a Week | Month switch has none. Forward goes as far as today, or as `lastEntry`, an entry dated ahead.
 */
export function useActivityPeriod(monthAnchor: Date | null, lastEntry: string | null = null) {
  // Refreshed on every focus, not frozen at mount: this tab never unmounts, so a `useMemo(..., [])` "today"
  // would report yesterday's date for anyone returning to it after midnight.
  const [todayDate, setTodayDate] = useState(() => new Date());
  const [anchor, setAnchor] = useState(monthAnchor ?? todayDate);
  const [viewScope, setViewScope] = useState<'week' | 'month'>(monthAnchor ? 'month' : 'week');
  const [direction, setDirection] = useState<-1 | 0 | 1>(0);
  // A week is the Sunday-to-Saturday row of one calendar month, cut at the month's edges.
  const week = useMemo(() => weekContaining(anchor), [anchor]);
  const today = toLocalIsoDate(todayDate);
  const yesterday = addDaysToIsoDate(today, -1);
  const isCurrentMonth =
    anchor.getFullYear() === todayDate.getFullYear() && anchor.getMonth() === todayDate.getMonth();
  // The last day there is anything to see: stepping stops at the week or month that holds it.
  const lastDay = lastEntry && lastEntry > today ? lastEntry : today;
  const lastDate = useMemo(
    () => (lastDay === today ? todayDate : parseLocalIsoDate(lastDay)),
    [lastDay, today, todayDate]
  );
  const anchorEnd =
    viewScope === 'month'
      ? toLocalIsoDate(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0))
      : week.end;
  const atLast = anchorEnd >= lastDay;

  // Shared by the nav row's own chevron buttons and the swipe gestures,
  // so stepping the period is one piece of logic instead of two copies.
  const stepBack = useCallback(
    (feedback = true) => {
      if (feedback) haptics.tap();
      setDirection(-1);
      setAnchor((a) =>
        viewScope === 'month'
          ? new Date(a.getFullYear(), a.getMonth() - 1, 1)
          : stepWeekAnchor(a, -1, lastDate)
      );
    },
    [viewScope, lastDate]
  );
  const stepForward = useCallback(
    (feedback = true) => {
      if (feedback) haptics.tap();
      setDirection(1);
      setAnchor((a) => {
        if (viewScope === 'week') return stepWeekAnchor(a, 1, lastDate);
        const next = new Date(a.getFullYear(), a.getMonth() + 1, 1);
        return next > lastDate ? lastDate : next;
      });
    },
    [viewScope, lastDate]
  );

  const monthRange = useMemo(() => {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    return { fromDate: toLocalIsoDate(new Date(y, m, 1)), toDate: toLocalIsoDate(new Date(y, m + 1, 0)) };
  }, [anchor]);
  // Callers depend on these primitive dates, not on a range object rebuilt every render (which would re-run the
  // load each time).
  const fromDate = viewScope === 'month' ? monthRange.fromDate : week.start;
  const toDate = viewScope === 'month' ? monthRange.toDate : week.end;

  // Follow today only if the user was looking at the current period. A hidden
  // tab has no midnight timer, so check again when it receives focus.
  // True when that moved the period, whose own read then follows.
  const syncDay = useCallback(() => {
    const now = new Date();
    const day = toLocalIsoDate(now);
    if (day === today) return false;
    setTodayDate(now);
    if (today < fromDate || today > toDate) return false;
    setAnchor(now);
    return day < fromDate || day > toDate;
  }, [today, fromDate, toDate]);

  const changeScope = (scope: 'week' | 'month') => {
    if (scope === viewScope) return;
    setDirection(0);
    // Month → Week lands on this week when it's the current month, otherwise on the month's first week.
    if (scope === 'week' && viewScope === 'month') {
      setAnchor(isCurrentMonth ? todayDate : new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    }
    setViewScope(scope);
  };
  const goToToday = () => {
    setDirection(0);
    setAnchor(todayDate);
  };
  const pickMonth = (year: number, month: number) => {
    // Lands on the month's last day (or today, for the month in progress), so the week view would
    // open on that month's latest week. A month still to come opens on its first day.
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    setDirection(0);
    setAnchor(first > todayDate ? first : last > todayDate ? todayDate : last);
    setViewScope('month');
  };
  const pickWeek = (start: string) => {
    setDirection(0);
    setAnchor(parseLocalIsoDate(start));
    setViewScope('week');
  };

  return {
    todayDate,
    today,
    yesterday,
    anchor,
    setAnchor,
    viewScope,
    setViewScope,
    direction,
    setDirection,
    week,
    atLast,
    lastDay,
    fromDate,
    toDate,
    stepBack,
    stepForward,
    syncDay,
    changeScope,
    goToToday,
    pickMonth,
    pickWeek,
  };
}
