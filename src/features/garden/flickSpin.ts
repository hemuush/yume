/** The turning math behind the Garden's flick card, apart from the view so it can be tested. Angles are degrees. */

/** Degrees turned for each dp the finger moves. */
export const DEG_PER_DP = 0.6;
/** The fastest a flick can throw the card, in degrees a second. */
export const MAX_SPIN = 2600;
/** How long, in seconds, a flick's speed carries the card: decides which face it comes to rest on. */
const COAST = 0.25;

export function clampSpin(degPerSecond: number): number {
  return Math.max(-MAX_SPIN, Math.min(MAX_SPIN, degPerSecond));
}

/** Where a turn comes to rest: the multiple of `step` nearest to where its speed would carry it. */
export function restAngle(angle: number, speed: number, step: number): number {
  return step * Math.round((angle + speed * COAST) / step) || 0;
}

/** An angle folded into 0 to 359, so turns do not add up over many flicks. */
export function foldAngle(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

/** Whether the front is the face toward the viewer after tipping by `rx` and turning by `ry`. */
export function frontShowing(rx: number, ry: number): boolean {
  'worklet';
  return Math.cos((rx * Math.PI) / 180) * Math.cos((ry * Math.PI) / 180) >= 0;
}
