import { Easing } from 'react-native';

/**
 * App motion durations (ms) without a Reanimated import, so core-`Animated` code (the press feedback, the switch knob) runs
 * in tests without the Reanimated mock. `MOTION` in animation.ts adds the shared curve. The rule: motion is quiet and
 * short. Screen motion follows navigation, and content reveals and press feedback settle without a bounce.
 */
export const DURATIONS = {
  /** A button giving under the finger, and coming back. */
  pressIn: 75,
  pressOut: 165,
  /** Fades and highlight changes. */
  quick: 150,
  /** The tab indicator settles while the new tab is already usable. */
  tabSwitch: 210,
  /** Rows opening/closing, a swipe settling back, a bar or ring gliding to a new value (never up from empty). */
  standard: 180,
  /** A page turn (the month changing): out, then in. */
  slideOut: 75,
  slideIn: 145,
  /** The garden plant growing into its next stage. */
  grow: 240,
  /** Home's month ring and daily goal ring drawing in together, the two things that do draw in on first view. */
  ringDraw: 700,
  /** Today's tick and the daily goal ring gliding to a new day's spending, so the change can be seen. */
  spendGlide: 450,
  /** A day picked on the month ring rising out of it, and settling back. */
  lift: 160,
  /** How long a finger rests on the month ring before it starts reading days under it. */
  holdToRead: 180,
  /** How long a day read by holding stays on show after the finger lifts. */
  holdLinger: 1600,
  /** How long a button’s “done” tick stays before its sheet closes or the button comes back. */
  done: 380,
  /** Duration for customizable iOS native screen transitions. */
  screen: 200,
  /** A list row sliding into its new place / fading out when removed. */
  rowMove: 200,
  rowExit: 150,
} as const;

/** The shared fast-out, soft-landing curve for core-`Animated` code (MOTION.ease is the same curve for Reanimated). */
export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
/** Leaving: starts gently and speeds away (MOTION.exit is the same curve for Reanimated). */
export const EASE_EXIT = Easing.bezier(0.4, 0, 1, 1);
