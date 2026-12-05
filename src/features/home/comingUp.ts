import { daysUntilIsoDate, parseLocalIsoDate } from '@/lib/date';
import { DUE_SOON_DAYS, type Upcoming, type UpcomingItem } from './upcomingItems';

/** Home's Upcoming: the payments due in the next 10 days (and any overdue), the most pressing first. */
export type ComingUpItem = { kind: 'payment'; key: string; rank: number; item: UpcomingItem };

/** Outgoing payments further away than this stay out of Home; Scheduled lists them all. */
const PAYMENT_WINDOW_DAYS = 10;

/** Lower comes first. Overdue and upcoming payments lead when action is time-sensitive. */
function paymentRank(days: number): number {
  if (days <= 0) return 0;
  return days <= DUE_SOON_DAYS ? days : 60 + days;
}

export function buildComingUp(input: { upcoming: Upcoming; today: string }): ComingUpItem[] {
  const items: ComingUpItem[] = [];
  const reference = parseLocalIsoDate(input.today);
  for (const item of input.upcoming.all ?? [
    ...input.upcoming.items,
    ...(input.upcoming.next ? [input.upcoming.next] : []),
  ]) {
    if (item.sign !== '-' || item.amountMinor <= 0) continue;
    const days = daysUntilIsoDate(item.sortDate, reference);
    if (days > PAYMENT_WINDOW_DAYS) continue;
    items.push({ kind: 'payment', key: item.key, rank: paymentRank(days), item });
  }
  // Stable within a rank: the source's own order (soonest first) is kept.
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.rank - b.item.rank || a.index - b.index)
    .map(({ item }) => item);
}
