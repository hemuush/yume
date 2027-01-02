export function daysInMonthOf(iso: string): number {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * The elapsed day under a point, measured from the ring's centre; null inside the middle (where the balance sits) and
 * over days still to come.
 */
export function dayAtPoint(
  dx: number,
  dy: number,
  size: number,
  total: number,
  elapsed: number
): number | null {
  if (Math.hypot(dx, dy) < size * 0.28) return null;
  const turn = (Math.atan2(dy, dx) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
  const day = (Math.round((turn / (2 * Math.PI)) * total) % total) + 1;
  return day <= elapsed ? day : null;
}
