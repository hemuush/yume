import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { justAddedVersion, subscribeJustAdded, takeJustAdded } from '@/lib/justAdded';
import { timing } from '@/lib/animation';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from './homeInk';

/** Home needs a moment to come back into view after Add closes. */
const WAIT_MS = 220;
const FLIGHT_MS = 620;

export interface Flight {
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/**
 * An expense just saved, on its way: a coral drop goes in an arc from the Add button to today's mark on the ring, and
 * `onLand` answers it there. Each entry flies once. With reduced motion, or nowhere to fly (`route` gives null), it
 * lands at once.
 */
export function ExpenseDot({
  ids,
  route,
  onLand,
}: {
  ids: string[];
  /** Where the dot goes now, in the parent's own coordinates. */
  route: () => Flight | null;
  onLand: () => void;
}) {
  const reduce = useReduceMotion();
  const version = useSyncExternalStore(subscribeJustAdded, justAddedVersion);
  const t = useSharedValue(0);
  const path = useSharedValue<Flight>({ from: { x: 0, y: 0 }, to: { x: 0, y: 0 } });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      cancelAnimation(t);
    },
    [t]
  );
  const land = useEffectEvent(() => onLand());
  const fly = useEffectEvent(() => {
    const way = route();
    if (reduce || !way) {
      land();
      return;
    }
    path.set(way);
    t.set(0);
    t.set(withTiming(1, timing(FLIGHT_MS)));
    // The curve lands softly: the dot is on the mark a little before its time is up.
    timers.current.push(setTimeout(() => land(), FLIGHT_MS * 0.7));
  });
  const take = useEffectEvent(() => {
    if (!takeJustAdded(ids, 'homeBalance')) return;
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(() => fly(), WAIT_MS)];
  });
  const key = ids.join('|');
  useEffect(() => {
    take();
  }, [key, version]);

  const style = useAnimatedStyle(() => {
    const k = t.value;
    const { from, to } = path.value;
    return {
      opacity: k <= 0 || k >= 1 ? 0 : Math.min(1, k * 8),
      transform: [
        { translateX: from.x + (to.x - from.x) * k - Math.sin(k * Math.PI) * 25 },
        { translateY: from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 46 },
        { scale: (1 + 0.9 * Math.sin(k * Math.PI)) * (1 - 0.45 * k) },
      ],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.dot, style]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dot: {
      position: 'absolute',
      left: -8,
      top: -8,
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: homeInk.dot,
    },
  })
);
