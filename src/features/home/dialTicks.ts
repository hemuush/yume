/** Tick lengths in the dial's own units: a day with nothing spent still shows, and the biggest day is the longest. */
const MIN_LENGTH = 9;
const MAX_LENGTH = 35;
const FUTURE_LENGTH = 6;
/** The marks a ring has room for: the longest month. A shorter month leaves the last ones unseen. */
export const MARKS = 31;

export interface DialTick {
  day: number;
  state: 'past' | 'today' | 'future';
  length: number;
  /** That day's spending against the month's biggest day, 0 to 1. */
  share: number;
}

export function daysInMonthOf(iso: string): number {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * One tick per day of the month `today` is in. Days up to and including today are sized by that day's spending against
 * the month's biggest day (so one large purchase does not flatten the rest into nothing); later days are short stubs.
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
    if (day > todayDay) return { day, state: 'future', length: FUTURE_LENGTH, share: 0 };
    const share = biggest > 0 ? (spent.get(day) ?? 0) / biggest : 0;
    return {
      day,
      state: day === todayDay ? 'today' : 'past',
      length: MIN_LENGTH + share * (MAX_LENGTH - MIN_LENGTH),
      share,
    };
  });
}

/** The ring's measures for a side of `size` dp. */
export function ringOf(size: number) {
  const radius = size / 2 - 12;
  const scale = radius / 95;
  return {
    /** Where the marks end, outside. */
    radius,
    scale,
    bandOuter: radius + 4 * scale,
    bandInner: radius - 32 * scale,
    /** The line round it, which the bill dots sit on. */
    line: radius + 7,
    /** Half the width the balance has in the middle. */
    well: radius * 0.68,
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
  ahead: boolean[];
  /** How much of the month has gone, 0 to 1. */
  gone: number;
}

const DOT = 3.8;

export function dialMarks(ticks: DialTick[], size: number, currentMonth: boolean): DialMarks {
  const { radius, scale } = ringOf(size);
  const days = Array.from({ length: MARKS }, (_, i) => ticks[i]);
  const isDot = (tick: DialTick | undefined) => !tick || tick.state === 'future';
  const elapsed = ticks.filter((tick) => tick.state === 'past').length + 0.5;
  return {
    height: days.map((tick) => (isDot(tick) ? DOT : tick.length * 0.72 * scale)),
    width: days.map((tick) =>
      isDot(tick) ? DOT : (currentMonth && tick.state === 'today' ? 6.6 : 5.2) * scale
    ),
    out: days.map((tick) => (isDot(tick) ? radius - 2 : radius)),
    angle: days.map((_, i) => (i / ticks.length) * 2 * Math.PI),
    on: days.map((tick) => (tick ? 1 : 0)),
    ahead: days.map(isDot),
    gone: currentMonth ? elapsed / ticks.length : 1,
  };
}

/** The day whose mark lies in the direction (x, y) from the ring's middle, in a month of `total` days. */
export function dayUnder(x: number, y: number, total: number): number {
  const turn = (Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
  return (Math.round((turn / (2 * Math.PI)) * total) % total) + 1;
}
