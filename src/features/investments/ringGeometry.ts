/** The ring's shapes, in its own units: the centre is 0, 0 and angles run clockwise from the top. */
export const RING = { inner: 92, outer: 126, grow: 7, well: 82, half: 134 } as const;
const MIDDLE = (RING.inner + RING.outer) / 2;
const TAU = Math.PI * 2;
/** The least a slice takes, so the smallest holding can still be seen. */
const LEAST = 0.075;

export interface Arc {
  from: number;
  to: number;
  middle: number;
}

/** Where each value's slice starts and ends; together they fill the ring. Worth nothing, a value takes no room. */
export function arcsOf(values: number[]): Arc[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0);
  if (total <= 0) return values.map(() => ({ from: 0, to: 0, middle: 0 }));
  const raw = values.map((v) => (v > 0 ? Math.max(LEAST, (v / total) * TAU) : 0));
  const scale = TAU / raw.reduce((sum, a) => sum + a, 0);
  let at = 0;
  return raw.map((a) => {
    const from = at;
    at += a * scale;
    return { from, to: at, middle: (from + at) / 2 };
  });
}

const point = (radius: number, angle: number) =>
  `${(radius * Math.sin(angle)).toFixed(2)} ${(-radius * Math.cos(angle)).toFixed(2)}`;

/** A slice between two radii and two angles. `roundFrom` and `roundTo` soften the corners at its start and end. */
export function slicePath(
  inner: number,
  outer: number,
  from: number,
  to: number,
  roundFrom: number,
  roundTo: number
): string {
  const room = ((to - from) * inner) / 2.1;
  const a = Math.min(roundFrom, room);
  const b = Math.min(roundTo, room);
  const large = to - from > Math.PI ? 1 : 0;
  return [
    `M${point(outer, from + a / outer)}`,
    `A${outer} ${outer} 0 ${large} 1 ${point(outer, to - b / outer)}`,
    `Q${point(outer, to)} ${point(outer - b, to)}`,
    `L${point(inner + b, to)}`,
    `Q${point(inner, to)} ${point(inner, to - b / inner)}`,
    `A${inner} ${inner} 0 ${large} 0 ${point(inner, from + a / inner)}`,
    `Q${point(inner, from)} ${point(inner + a, from)}`,
    `L${point(outer - a, from)}`,
    `Q${point(outer, from)} ${point(outer, from + a / outer)}Z`,
  ].join('');
}

export interface Slice {
  /** The whole slice. */
  whole: string;
  /** Its end, as long as what the holding earned; null when it earned nothing that would show. */
  earned: string | null;
  /** Where its picture sits, and whether there is room for one. */
  icon: { angle: number; radius: number } | null;
}

/** The shapes of one holding. `earnedShare` is the part of its worth that is gain (0 to 1). */
export function sliceOf(arc: Arc, earnedShare: number, only: boolean, picked = false): Slice {
  const gap = only ? 0.035 : 2.4 / MIDDLE;
  const from = arc.from + gap;
  const to = arc.to - gap;
  const inner = picked ? RING.inner - 1 : RING.inner;
  const outer = picked ? RING.outer + RING.grow : RING.outer;
  const share = Math.max(0, Math.min(0.9, earnedShare));
  const cut = to - (to - from) * share;
  const shows = (to - cut) * MIDDLE > 1.5;
  return {
    whole: slicePath(inner, outer, from, to, 9, 9),
    earned: shows ? slicePath(inner, outer, cut, to, 0, 9) : null,
    icon: (cut - from) * MIDDLE > 26 ? { angle: (from + cut) / 2, radius: (inner + outer) / 2 } : null,
  };
}

/** The angle that brings `middle` to the top by the shorter way round from `now`. */
export function turnTo(middle: number, now: number): number {
  const by = (((-middle - now + Math.PI) % TAU) + TAU) % TAU;
  return now + by - Math.PI;
}

/** What a touch at x, y landed on: a slice's place, the middle, or nothing. */
export function hitTest(x: number, y: number, arcs: Arc[], turn: number): number | 'middle' | null {
  const distance = Math.hypot(x, y);
  if (distance < RING.inner - 4) return 'middle';
  if (distance > RING.half + 6) return null;
  const angle = (((Math.atan2(x, -y) - turn) % TAU) + TAU) % TAU;
  const at = arcs.findIndex((arc) => angle >= arc.from && angle < arc.to);
  return at < 0 ? null : at;
}
