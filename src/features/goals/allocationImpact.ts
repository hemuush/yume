import type { GoalReservationSummary } from '@/db/goalReservations';

export type Allocation = Pick<GoalReservationSummary, 'balanceMinor' | 'reservedMinor' | 'follower'>;

// Delta is the change in reserved money plus any net payment from this account.
export function allocationImpact(
  { balanceMinor, reservedMinor, follower }: Allocation,
  delta: number,
  own = 0,
  price = Infinity
) {
  const free = balanceMinor - reservedMinor;
  const before = Math.max(0, free);
  const remaining = free - delta;
  const after = Math.max(0, remaining);
  const maximum = Math.min(price, own + before);
  const protectedLimit = Math.min(maximum, Math.max(0, own + free - (follower?.targetMinor ?? 0)));
  return {
    before,
    remaining,
    after,
    maximum,
    protectedLimit,
    dropsBelow: !!follower && before >= follower.targetMinor && after < follower.targetMinor,
  };
}
