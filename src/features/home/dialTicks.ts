/** The marks a ring has room for: the longest month. A shorter month leaves the last ones unseen. */
export const MARKS = 31;

export interface DialTick {
  day: number;
  state: 'past' | 'today' | 'future';
  /** That day's spending against the month's biggest day, 0 to 1. */
  share: number;
}

export function daysInMonthOf(iso: string): number {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * One tick per day of the month `today` is in. Days up to and including today are sized by that day's spending against
 * the month's biggest day (so one large purchase does not flatten the rest into nothing); later days have no share.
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
    if (day > todayDay) return { day, state: 'future', share: 0 };
    const share = biggest > 0 ? (spent.get(day) ?? 0) / biggest : 0;
    return {
      day,
      state: day === todayDay ? 'today' : 'past',
      share,
    };
  });
}

/** The ring's measures for a side of `size` dp. */
export function ringOf(size: number) {
  const scale = size / 290;
  return {
    /** Where the marks end, outside. */
    radius: 122 * scale,
    scale,
    /** Half the white face in the middle, which the balance stands on. */
    face: size * 0.31,
  };
}

/** What each of the ring's marks is drawn from, by day, in dp and radians. Plain numbers, read on the UI thread. */
export interface DialMarks {
  height: number[];
  width: number[];
  /** How far from the middle a mark ends. */
  out: number[];
  angle: number[];
  /** 0 for a day this month does not have. */
  on: number[];
}

export function dialMarks(ticks: DialTick[], size: number, currentMonth: boolean): DialMarks {
  const { radius, scale } = ringOf(size);
  const days = Array.from({ length: MARKS }, (_, i) => ticks[i]);
  const width = days.map((tick) => (currentMonth && tick?.state === 'today' ? 4.2 : 2.8) * scale);
  return {
    // From a stub to a mark almost three times as long, with its round ends on top.
    height: days.map((tick, i) => {
      const long = !tick || tick.state === 'future' ? 7 : 8 + tick.share * 14;
      return long * scale + width[i];
    }),
    width,
    out: width.map((w) => radius + w / 2),
    angle: days.map((_, i) => (i / ticks.length) * 2 * Math.PI),
    on: days.map((tick) => (tick ? 1 : 0)),
  };
}

/** The day whose mark lies in the direction (x, y) from the ring's middle, in a month of `total` days. */
export function dayUnder(x: number, y: number, total: number): number {
  const turn = (Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
  return (Math.round((turn / (2 * Math.PI)) * total) % total) + 1;
}
