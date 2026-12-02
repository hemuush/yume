import { formatMoney } from '@/lib/money';
export { daysLeftInMonth } from '@/lib/date';

/**
 * What can be spent each remaining day and still end the month free: what is free now over the days to come.
 * Null when nothing is free or no days are left, so Home shows no figure rather than a meaningless one.
 */
export function dailyAllowance(freeMinor: number, daysLeft: number): number | null {
  if (!(freeMinor > 0) || daysLeft < 1) return null;
  return Math.round(freeMinor / daysLeft);
}

/** A day this many times the daily goal is a one-off, not a slip: said calmly. */
const BIG_DAY_FACTOR = 4;

/**
 * Today against the daily spending goal (Settings › Money), in one short line, or null without a goal. `spentMinor`
 * is what went out today, which refunds never refill.
 */
export function dailyGoalLine(
  spentMinor: number,
  goalMinor: number | null
): { text: string; over: boolean } | null {
  if (goalMinor == null || goalMinor <= 0) return null;
  const spent = Math.max(0, spentMinor);
  if (spent > goalMinor * BIG_DAY_FACTOR) return { text: 'A big day, well past your daily goal', over: true };
  if (spent > goalMinor)
    return { text: `${formatMoney(spent - goalMinor)} over your daily goal`, over: true };
  return { text: `${formatMoney(goalMinor - spent)} left of your daily goal`, over: false };
}
