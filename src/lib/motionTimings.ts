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
  /** Home's month ring drawing in day by day, the one thing that does draw in on first view. */
  ringDraw: 800,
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
