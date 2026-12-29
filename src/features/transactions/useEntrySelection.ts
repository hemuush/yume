import { useCallback, useMemo, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Transaction } from '@/types';

/**
 * Activity's Select: which of the entries on the list are ticked. Only what the list shows counts, so an entry that a
 * filter, a search or another period took off the screen is never moved or deleted unseen. The phone's back button
 * leaves it, as it leaves search.
 */
export function useEntrySelection(days: { items: Transaction[] }[]) {
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);
  const on = ticked !== null;
  const shownIds = useMemo(() => (on ? days.flatMap((day) => day.items.map((tx) => tx.id)) : []), [on, days]);
  const ids = useMemo(() => shownIds.filter((id) => ticked?.has(id)), [shownIds, ticked]);
  const stop = useCallback(() => setTicked(null), []);
  const toggle = useCallback(
    (tx: Transaction) =>
      setTicked((current) => {
        const next = new Set(current);
        if (!next.delete(tx.id)) next.add(tx.id);
        return next;
      }),
    []
  );
  useFocusEffect(
    useCallback(() => {
      if (!on) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        stop();
        return true;
      });
      return () => back.remove();
    }, [on, stop])
  );
  const allTicked = ids.length > 0 && ids.length === shownIds.length;
  return {
    on,
    /** The ticked entries on show, or undefined while not selecting: what the days draw. */
    ticked: ticked ?? undefined,
    ids,
    allTicked,
    start: useCallback(() => setTicked(new Set()), []),
    stop,
    toggle,
    toggleAll: () => setTicked(new Set(allTicked ? [] : shownIds)),
  };
}
