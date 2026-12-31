/** Tick lengths in the dial's 330-unit space: a day with nothing spent still shows, and the biggest day is the longest. */
const MIN_LENGTH = 6;
const MAX_LENGTH = 22;
const FUTURE_LENGTH = 4;

interface DialTick {
  day: number;
  state: 'past' | 'today' | 'future';
  length: number;
}

export function daysInMonthOf(iso: string): number {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * One tick per day of the month `today` is in. Days up to and including today are sized by that day's spending against
 * the month's biggest day, by its square root, so one large purchase does not flatten the rest into nothing; later days
 * are short stubs.
 */
export function dialTicks(daily: { date: string; totalMinor: number }[], today: string): DialTick[] {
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
    if (day > todayDay) return { day, state: 'future', length: FUTURE_LENGTH };
    const share = biggest > 0 ? (spent.get(day) ?? 0) / biggest : 0;
    return {
      day,
      state: day === todayDay ? 'today' : 'past',
      length: MIN_LENGTH + Math.sqrt(share) * (MAX_LENGTH - MIN_LENGTH),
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
