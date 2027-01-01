import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { theme } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { themedStyles } from '@/theme/themedStyles';

/** How wide a bar is in every chart. */
export const CAPSULE = 14;

/** How tall the fill is for a share (0 to 1) of the tallest bar: anything at all shows as a full round. */
export function capsuleFill(share: number, height: number, width: number = CAPSULE): number {
  return share > 0 ? width + Math.min(1, share) * (height - width) : 0;
}

/**
 * One bar of a chart: a pale capsule filled from below, round at any height. The bar being read (`on`) is in the logo's
 * coral, the others in the one blue, or in `color` where that says something (late, money in). It shows at its height at
 * once and glides only when its value changes. Core `Animated`, not Reanimated, so it also moves inside a sheet's own
 * window.
 */
export function Capsule({
  share,
  height,
  width = CAPSULE,
  on = false,
  color,
}: {
  share: number;
  height: number;
  /** Narrower only where two stand side by side for one month. */
  width?: number;
  on?: boolean;
  color?: string;
}) {
  const reduce = useReduceMotion();
  const target = height - capsuleFill(share, height, width);
  const [top] = useState(() => new Animated.Value(target));
  const shown = useRef(target);
  useEffect(() => {
    if (shown.current === target) return;
    shown.current = target;
    if (reduce) {
      top.setValue(target);
      return;
    }
    const glide = Animated.timing(top, {
      toValue: target,
      duration: DURATIONS.standard,
      easing: EASE_OUT,
      useNativeDriver: true,
    });
    glide.start();
    // Stopped when the bar goes or its height changes again, so no frame runs for a bar that has left.
    return () => glide.stop();
  }, [target, reduce, top]);
  return (
    <View style={[styles.track, { width, height }]}>
      <Animated.View
        style={[
          styles.fill,
          { width, height },
          !!color && { backgroundColor: color },
          on && styles.fillOn,
          { transform: [{ translateY: top }] },
        ]}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    track: {
      borderRadius: CAPSULE / 2,
      overflow: 'hidden',
      backgroundColor: theme.colors.track,
    },
    // Slides up inside the capsule, which clips it: its top stays round at any height.
    fill: {
      borderTopLeftRadius: CAPSULE / 2,
      borderTopRightRadius: CAPSULE / 2,
      backgroundColor: theme.colors.data,
    },
    fillOn: { backgroundColor: theme.colors.coral },
  })
);
