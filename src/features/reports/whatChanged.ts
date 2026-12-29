import { isFixedCategoryName } from '@/lib/fixedCategory';
import { roundedMinor } from '@/lib/round';
import type { CategoryBreakdownItem } from '@/db/reports';

/** All spending, the everyday part of it, or the bills (rent, EMI, insurance, subscriptions). */
export type SpendFilter = 'all' | 'everyday' | 'bills';

export const filterSpend = <T extends { name: string }>(rows: T[], filter: SpendFilter): T[] =>
  filter === 'all' ? rows : rows.filter((r) => isFixedCategoryName(r.name) === (filter === 'bills'));

export interface CategoryChange {
  categoryId: string;
  name: string;
  color: string;
  isSensitive?: boolean;
  nowMinor: number;
  beforeMinor: number;
  diffMinor: number;
}

/** Every category either period spent in, with how much more or less it took; the biggest moves first. */
export function categoryChanges(
  current: CategoryBreakdownItem[],
  previous: CategoryBreakdownItem[]
): CategoryChange[] {
  const before = new Map(previous.map((c) => [c.categoryId, c]));
  const ids = new Set([...current, ...previous].map((c) => c.categoryId));
  const now = new Map(current.map((c) => [c.categoryId, c]));
  return [...ids]
    .map((id) => {
      const row = now.get(id) ?? before.get(id)!;
      const nowMinor = roundedMinor(now.get(id)?.totalMinor ?? 0);
      const beforeMinor = roundedMinor(before.get(id)?.totalMinor ?? 0);
      return {
        categoryId: id,
        name: row.name,
        color: row.color,
        isSensitive: row.isSensitive,
        nowMinor,
        beforeMinor,
        diffMinor: nowMinor - beforeMinor,
      };
    })
    .sort((a, b) => Math.abs(b.diffMinor) - Math.abs(a.diffMinor) || a.name.localeCompare(b.name));
}
