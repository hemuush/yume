/**
 * Caps period-over-period percentage changes everywhere the same way: a near-empty prior period gives a
 * correct but unreadable number like "3116%" that would overflow some screens.
 */
export function formatPctChange(pct: number): string {
  const abs = Math.abs(pct);
  return abs > 999 ? '>999%' : `${Math.round(abs)}%`;
}
