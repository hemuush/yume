import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** How long Home takes to arrive, in ms. Every part reads its own stretch of this one clock. */
export const OPENING_MS = 1700;
/** A moment for the splash to leave before anything moves. */
const START_MS = 120;
/** The first section after the month, and the wait before each one after it. */
const FIRST_SECTION = 110;
const SECTION_STEP = 70;
const RISE_MS = 420;
const RISE_BY = 26;
/** How far a section leans back before it lands, in degrees. */
const RISE_LEAN = 16;

/** How far a stretch of the opening has come, 0 to 1, landing softly. */
export function openingPart(clock: number, start: number, length: number): number {
  'worklet';
  const t = Math.min(1, Math.max(0, (clock - start) / length));
  return 1 - Math.pow(1 - t, 3);
}

/** Grows a little past its size and settles. */
export function pop(t: number): number {
  'worklet';
  return 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
}

const OpeningContext = createContext<SharedValue<number> | null>(null);

/**
 * Home's opening, once per launch: a single clock on the UI thread that the ring, the figures and the sections all
 * read. `ready` starts it, when there is something to show. With reduced motion it stands at its end from the start.
 */
export function HomeOpening({ ready, children }: { ready: boolean; children: ReactNode }) {
  const reduce = useReduceMotion();
  const clock = useSharedValue(reduce ? OPENING_MS : 0);
  useEffect(() => {
    if (reduce) {
      cancelAnimation(clock);
      clock.set(OPENING_MS);
    } else if (ready && clock.get() === 0) {
      const run = withTiming(OPENING_MS, { duration: OPENING_MS, easing: Easing.linear });
      clock.set(withDelay(START_MS, run));
    }
  }, [ready, reduce, clock]);
  return <OpeningContext value={clock}>{children}</OpeningContext>;
}

/** The opening's clock; outside Home (a test, a preview) it is already over. */
export function useOpening(): SharedValue<number> {
  const over = useSharedValue(OPENING_MS);
  return useContext(OpeningContext) ?? over;
}

/** One section of Home arriving: it rises into place after the ones above it. */
export function Rise({
  order,
  style,
  children,
}: {
  /** 0 for the first section under the month panel. */
  order: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const clock = useOpening();
  const rise = useAnimatedStyle(() => {
    const t = openingPart(clock.value, FIRST_SECTION + order * SECTION_STEP, RISE_MS);
    return {
      opacity: t,
      transform: [
        { perspective: 700 },
        { translateY: (1 - t) * RISE_BY },
        { rotateX: `${-(1 - t) * RISE_LEAN}deg` },
      ],
    };
  });
  // Faded as one picture: fading the cards one by one would let Android's shadows show through them.
  return (
    <Animated.View needsOffscreenAlphaCompositing style={[style, rise]}>
      {children}
    </Animated.View>
  );
}
