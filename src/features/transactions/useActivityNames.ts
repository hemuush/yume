import { useCallback, useMemo } from 'react';
import { getCachedCurrency } from '@/db/settings';
import { categoryPath, parentNameOf } from '@/lib/categoryLabel';
import type { Account, Category } from '@/types';

/** The names and currencies a day of the list reads. Stable, so a day only redraws when its own entries change. */
export function useActivityNames(accounts: Account[], categoriesById: ReadonlyMap<string, Category>) {
  const labelKey = useMemo(() => JSON.stringify(accounts.map((a) => [a.id, a.name, a.currency])), [accounts]);
  const accountLabels = useMemo(
    () =>
      new Map(
        (JSON.parse(labelKey) as [string, string, string][]).map(([id, name, currency]) => [
          id,
          { name, currency },
        ])
      ),
    [labelKey]
  );
  const accountName = useCallback((id: string) => accountLabels.get(id)?.name ?? '—', [accountLabels]);
  const accountCurrency = useCallback(
    (id: string) => accountLabels.get(id)?.currency ?? getCachedCurrency(),
    [accountLabels]
  );
  const categoryName = useCallback(
    (id: string | null) => (id ? categoriesById.get(id)?.name : undefined) ?? '—',
    [categoriesById]
  );
  // A filter chip is one line, so a subcategory carries its parent: "Food & Dining › Zomato".
  const categoryPathName = (id: string) => categoryPath(categoryName(id), parentNameOf(id, categoriesById));
  return { accountName, accountCurrency, categoryName, categoryPathName };
}
