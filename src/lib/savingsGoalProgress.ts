/**
 * A goal's progress, derived once so GoalTile, GoalDetailModal and Home chips agree. `percent` is clamped to
 * 100: saving past the goal is real, but the ring can't depict more than a full circle.
 */
interface GoalProgress {
  percent: number;
  done: boolean;
}

/** The share as whole percent. Rounded, but 100% is kept for a goal that is really reached. */
export function percentText(currentAmountMinor: number, targetAmountMinor: number): string {
  const { percent, done } = goalProgress(currentAmountMinor, targetAmountMinor);
  return `${done ? 100 : Math.min(99, Math.round(percent))}%`;
}

export function goalProgress(currentAmountMinor: number, targetAmountMinor: number): GoalProgress {
  if (targetAmountMinor <= 0) return { percent: 0, done: false };
  const raw = (currentAmountMinor / targetAmountMinor) * 100;
  return { percent: Math.min(100, Math.max(0, raw)), done: currentAmountMinor >= targetAmountMinor };
}
