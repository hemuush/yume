import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCategoryTotals, getCategoryUseCounts, listCategories } from '@/db/ledger';
import { windowRange } from '@/lib/period';
import { reuseUnchanged } from '@/lib/stableData';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import type { Category } from '@/types';

const NONE: Category[] = [];

const sameCounts = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>) =>
  a.size === b.size && [...a].every(([id, n]) => b.get(id) === n);
const NO_COUNTS: ReadonlyMap<string, number> = new Map();

/**
 * What the Categories page reads: every category, archived ones too, reloaded when the page is shown after a write. A
 * category whose row did not change stays the very same object, a reload that found nothing new sets no state, and the
 * lists made from it (active, archived, by kind) keep their identity until the categories change.
 */
export function useCategoriesData() {
  const [allCategories, setAllCategories] = useState(NONE);
  // What is held, so a reload that found nothing new sets no state (React still draws a component once for a state
  // update that changes nothing).
  const held = useRef(NONE);
  // Entries per category: a nicety, so a failed read just leaves the rows without it.
  const [useCounts, setUseCounts] = useState(NO_COUNTS);
  const heldCounts = useRef(NO_COUNTS);
  // This month's money per category, as extra as the counts.
  const [monthTotals, setMonthTotals] = useState<ReadonlyMap<string, number> | null>(null);
  const heldTotals = useRef<ReadonlyMap<string, number> | null>(null);
  // Only the newest load may land, and none after the page is gone.
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current += 1;
    },
    []
  );
  const loadCategories = useCallback(async () => {
    const id = ++request.current;
    const list = await listCategories(true);
    const counts = await Promise.resolve()
      .then(() => getCategoryUseCounts())
      .catch(() => null);
    const totals = await Promise.resolve()
      .then(() => getCategoryTotals(windowRange({ granularity: 'month', offset: 0 })))
      .catch(() => null);
    if (id !== request.current) return;
    if (totals && (!heldTotals.current || !sameCounts(heldTotals.current, totals))) {
      heldTotals.current = totals;
      setMonthTotals(totals);
    }
    if (counts && !sameCounts(heldCounts.current, counts)) {
      heldCounts.current = counts;
      setUseCounts(counts);
    }
    const next =
      list.length === 0 && held.current.length === 0 ? held.current : reuseUnchanged(held.current, list);
    if (next === held.current) return;
    held.current = next;
    setAllCategories(next);
  }, []);
  const { loaded, hasData, loadError, reload } = useScreenLoad(loadCategories);
  const lists = useMemo(() => {
    const active = allCategories.filter((c) => !c.archived);
    return {
      active,
      archived: allCategories.filter((c) => c.archived),
      expense: active.filter((c) => c.kind === 'expense'),
      income: active.filter((c) => c.kind === 'income'),
    };
  }, [allCategories]);
  return { allCategories, useCounts, monthTotals, ...lists, loaded, hasData, loadError, reload };
}
