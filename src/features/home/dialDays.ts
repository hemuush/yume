/** Bead radii in the ring's 330-unit space: a day with nothing spent still shows, and the biggest day is the largest. */
const MIN_RADIUS = 2.6;
const MAX_RADIUS = 9;
const FUTURE_RADIUS = 2.2;

interface DialDay {
  day: number;
  state: 'past' | 'today' | 'future';
  radius: number;
}

export function daysInMonthOf(iso: string): number {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * One bead per day of the month `today` is in. Days up to and including today are sized by that day's spending against
 * the month's biggest day, by its square root, so one large purchase does not shrink the rest to nothing; later days are
 * small dots.
 */
export function dialDays(daily: { date: string; totalMinor: number }[], today: string): DialDay[] {
  const month = today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  const spent = new Map<number, number>();
  for (const d of daily) {
    if (d.date.slice(0, 7) !== month || d.totalMinor <= 0) continue;
    const day = Number(d.date.slice(8, 10));
    spent.set(day, (spent.get(day) ?? 0) + d.totalMinor);
  }
  const biggest = Math.max(0, ...spent.values());
  return Array.from({ length: daysInMonthOf(today) }, (_, i) => {
    const day = i + 1;
    if (day > todayDay) return { day, state: 'future', radius: FUTURE_RADIUS };
    const share = biggest > 0 ? (spent.get(day) ?? 0) / biggest : 0;
    return {
      day,
      state: day === todayDay ? 'today' : 'past',
      radius: MIN_RADIUS + Math.sqrt(share) * (MAX_RADIUS - MIN_RADIUS),
    };
  });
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
