import { useEffect } from 'react';
import { I18nManager, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';

/** The wait between one row starting to fill and the next, and the most rows that wait in turn. */
const STEP = 45;
const MOST_STEPS = 10;

/**
 * A row's fill: it grows in when the page opens, each row a moment after the one above, and then glides to a new
 * value like every other bar. With motion reduced it is simply there.
 */
export function RowFill({
  animKey,
  pct,
  index,
  style,
}: {
  animKey: string;
  /** 0-100. */
  pct: number;
  index: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const value = useDrawnValue(animKey, Math.min(100, Math.max(0, pct)));
  const intro = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    intro.value = reduce
      ? 1
      : withDelay(Math.min(index, MOST_STEPS) * STEP, withTiming(1, timing(DURATIONS.grow)));
  }, [reduce, index, intro]);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: (value.value / 100) * intro.value }],
  }));
  return (
    <Animated.View
      style={[style, { width: '100%', transformOrigin: I18nManager.isRTL ? 'right' : 'left' }, animatedStyle]}
    />
  );
}
