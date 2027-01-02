import { formatMaskableMoney } from '@/lib/money';
import type { Category } from '@/types';

/**
 * This month's money for each category row, written out. A parent's takes in its subcategories, as its page does. With
 * amounts hidden, a family with any private member is masked, as its page hides it.
 */
export function categoryAmounts(
  categories: Category[],
  totals: ReadonlyMap<string, number>,
  hideAmounts: boolean
): ReadonlyMap<string, string> {
  const root = (c: Category) => c.parentId ?? c.id;
  const privateFamilies = new Set(categories.filter((c) => c.isSensitive).map(root));
  const sums = new Map<string, number>();
  for (const c of categories) {
    const own = totals.get(c.id) ?? 0;
    sums.set(c.id, (sums.get(c.id) ?? 0) + own);
    if (c.parentId) sums.set(c.parentId, (sums.get(c.parentId) ?? 0) + own);
  }
  return new Map(
    categories.map((c) => [
      c.id,
      // Refunds can outweigh what was spent: never below nothing.
      formatMaskableMoney(Math.max(0, sums.get(c.id) ?? 0), {
        masked: hideAmounts && privateFamilies.has(root(c)),
      }),
    ])
  );
}
