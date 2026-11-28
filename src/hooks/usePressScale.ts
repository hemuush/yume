import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from './useReduceMotion';

/**
 * Tappable cards and buttons shrink slightly under the finger and ease back to their original size on release.
 * Scaling keeps the card and its shadow opaque throughout the press.
 */
export function usePressScale(pressedScale = 0.97) {
  // Nothing shrinks more than 5%, so a big card never looks like it collapses.
  const targetScale = Math.max(0.95, Math.min(0.995, pressedScale));
  // Lazy state init (not useRef.current) so the Animated.Value is created once
  // and read as a plain value in render — the shape the hooks lint rules want.
  const [scale] = useState(() => new Animated.Value(1));
  const reduce = useReduceMotion();
  useEffect(() => {
    scale.stopAnimation();
    scale.setValue(1);
    return () => scale.stopAnimation();
  }, [reduce, scale]);

  const onPressIn = () => {
    scale.stopAnimation();
    if (reduce) {
      scale.setValue(1);
      return;
    }
    Animated.timing(scale, {
      toValue: targetScale,
      useNativeDriver: true,
      duration: 90,
      easing: EASE_OUT,
    }).start();
  };
  const onPressOut = () => {
    scale.stopAnimation();
    if (reduce) {
      scale.setValue(1);
      return;
    }
    Animated.timing(scale, { toValue: 1, useNativeDriver: true, duration: 120, easing: EASE_OUT }).start();
  };

  return {
    animatedStyle: { transform: [{ scale }] },
    onPressIn,
    onPressOut,
  };
}
