import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from './useReduceMotion';

/** How long the gold holds before it starts to fade. */
const HOLD_MS = 450;
const FADE_MS = 900;

/** The opacity of a gold wash that shows, holds and fades. Null while there is none. */
export function useGoldGlow() {
  const reduce = useReduceMotion();
  // Made only when a glow starts: nearly every row on a long list never glows, so none pays for one on mount.
  const [glow, setGlow] = useState<Animated.Value | null>(null);
  // Held in a ref, not stopped by the starting effect's cleanup: a later mark re-runs that effect, and
  // stopping a glow mid-way would leave it stuck on.
  const running = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => () => running.current?.stop(), []);

  const start = useCallback(() => {
    const value = new Animated.Value(1);
    setGlow(value);
    const anim = Animated.sequence([
      Animated.delay(reduce ? HOLD_MS + FADE_MS : HOLD_MS),
      Animated.timing(value, {
        toValue: 0,
        duration: reduce ? 0 : FADE_MS,
        easing: EASE_OUT,
        useNativeDriver: true,
      }),
    ]);
    running.current?.stop();
    running.current = anim;
    anim.start(({ finished }) => {
      if (finished) setGlow(null);
    });
  }, [reduce]);

  return [glow, start] as const;
}
