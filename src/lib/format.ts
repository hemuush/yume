/**
 * Caps period-over-period percentage changes everywhere the same way: a near-empty prior period gives a
 * correct but unreadable number like "3116%" that would overflow some screens.
 */
/** "54%", or "<1%" for a real but tiny share rather than a misleading "0%". */
export function sharePct(fraction: number): string {
  const pct = fraction * 100;
  return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
}

export function formatPctChange(pct: number): string {
  const abs = Math.abs(pct);
  return abs > 999 ? '>999%' : `${Math.round(abs)}%`;
}
