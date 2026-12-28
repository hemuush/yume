import { useCallback, useState } from 'react';
import type { Category } from '@/types';
import type { ActivityFilter, ActivityType } from './activityFilter';

/** What Activity's list is filtered by: the type chips, and the categories, accounts and label of the filter sheet. */
export function useActivityFilters() {
  const [type, setType] = useState<ActivityType>('all');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [label, setLabel] = useState<string | undefined>();
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const clear = useCallback(() => {
    setType('all');
    setLabel(undefined);
    setCategoryIds([]);
    setAccountIds([]);
  }, []);
  const apply = (next: ActivityFilter) => {
    setType(next.type);
    setCategoryIds(next.categoryIds);
    setAccountIds(next.accountIds);
    setLabel(next.expenseLabel);
  };
  /** A type chip: whatever is picked that the type cannot have is dropped with it. */
  const changeType = (value: ActivityType, categoriesById: ReadonlyMap<string, Category>) => {
    if (value === type) return;
    setType(value);
    // Money moved or invested has neither a label nor a category (as in the filter sheet).
    const categoryless = value === 'transfer' || value === 'invest';
    if (value === 'income' || categoryless) setLabel(undefined);
    if (categoryless) setCategoryIds([]);
    else if (value !== 'all') {
      setCategoryIds((ids) => ids.filter((id) => categoriesById.get(id)?.kind === value));
    }
  };
  // Categories and accounts picked in the filter sheet (the type has its own chips).
  const count = categoryIds.length + accountIds.length + (label ? 1 : 0);
  return {
    type,
    setType,
    categoryIds,
    setCategoryIds,
    label,
    setLabel,
    accountIds,
    setAccountIds,
    clear,
    apply,
    changeType,
    count,
    /** Nothing is filtered: the list is the whole period. */
    none: type === 'all' && count === 0,
  };
}
