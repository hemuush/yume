import { useCallback, useEffect, useState } from 'react';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import type { LoadedPeriod } from './useActivityLedger';

/** The Saturday that ends a month bar's week: a month's first bar can start on any day, and is that much shorter. */
const barEnd = (start: string) => addDaysToIsoDate(start, 6 - parseLocalIsoDate(start).getDay());

/**
 * The one day picked from the calendar, the week's columns or an Insights bar; the list then shows only it. The bar last tapped
 * (`selectedBar`) lifts while the rest fade (see SpendBarChart), and is cleared on a period change since its key
 * belongs to the old period's bars.
 */
export function useDayPick({
  loadedPeriod,
  today,
  searching,
  days,
  periodKey,
}: {
  loadedPeriod: LoadedPeriod;
  /** YYYY-MM-DD. */
  today: string;
  searching: boolean;
  /** The days with something to list, after the filters. */
  days: { date: string }[];
  /** The period asked for: the bar is let go as soon as it changes. */
  periodKey: string;
}) {
  const [selectedBar, setSelectedBar] = useState<string | null>(null);
  const [pick, setPick] = useState<{ period: string; date: string } | null>(null);
  useEffect(() => setSelectedBar(null), [periodKey]);

  const { fromDate, toDate, scope } = loadedPeriod;
  // A week and a month can contain the same date. Never render a new scope
  // with the previous scope's day filter, even for the first frame.
  const selectionPeriod = `${scope}:${fromDate}:${toDate}`;
  const pickedDay = pick?.period === selectionPeriod ? pick.date : null;
  if (pick && !pickedDay) setPick(null);
  const lastPast = toDate && toDate < today ? toDate : today;
  // A day still to come can be picked (and stepped to) when it has an entry dated ahead.
  const lastDay = days.reduce((last, d) => (d.date > last && d.date <= toDate ? d.date : last), lastPast);
  const selectedDay =
    !searching && fromDate && pickedDay && pickedDay >= fromDate && pickedDay <= toDate ? pickedDay : null;

  // One day at a time, inside the period on show.
  const canStepForward = !!selectedDay && selectedDay < lastDay;
  const canStepBack = !!selectedDay && selectedDay > fromDate;
  const stepDay = (dir: -1 | 1) => {
    if (!selectedDay) return;
    const next = addDaysToIsoDate(selectedDay, dir);
    if (next < fromDate || next > lastDay) return;
    setSelectedBar(null);
    setPick({ period: selectionPeriod, date: next });
  };
  /** A day tapped in the calendar or the week: tapping it again lets it go. */
  const toggleDay = useCallback(
    (date: string) => {
      setSelectedBar(null);
      setPick((previous) =>
        previous?.period === selectionPeriod && previous.date === date
          ? null
          : { period: selectionPeriod, date }
      );
    },
    [selectionPeriod]
  );
  const showAll = () => {
    setSelectedBar(null);
    setPick(null);
  };
  /** An Insights bar tapped. False when none of its days is in the list. */
  const pickBar = (key: string) => {
    haptics.tap();
    // A bar counts every entry, but the list may be filtered: only pick a bar whose day is in the list. A week's bar
    // is a day; a month's bar is a week, which lands on its newest day with entries.
    // An entry can be dated ahead, but a bar holds only what has happened, so it never lands on one.
    const weekEnd = barEnd(key);
    const last = weekEnd < lastPast ? weekEnd : lastPast;
    const hit =
      scope === 'week'
        ? days.find((group) => group.date === key && key <= lastPast)
        : days.find((group) => group.date >= key && group.date <= last);
    if (!hit) return false;
    setPick({ period: selectionPeriod, date: hit.date });
    setSelectedBar(key);
    return true;
  };
  /** Whether a day of the list belongs to the tapped bar. */
  const inSelectedBar = (date: string) =>
    selectedBar != null &&
    (scope === 'week' ? selectedBar === date : date >= selectedBar && date <= barEnd(selectedBar));

  return {
    selectedDay,
    selectedBar,
    canStepForward,
    canStepBack,
    stepDay,
    toggleDay,
    showAll,
    pickBar,
    inSelectedBar,
  };
}
