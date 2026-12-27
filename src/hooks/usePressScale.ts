import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from './useReduceMotion';

/**
 * Tappable cards and buttons shrink slightly under the finger and ease back to their original size on release.
 * Scaling keeps the card and its shadow opaque throughout the press.
 */
export function usePressScale(pressedScale = 0.982) {
  // Nothing shrinks more than 5%, so a big card never looks like it collapses.
  const targetScale = Math.max(0.95, Math.min(0.995, pressedScale));
  // Lazy state init (not useRef.current) so the Animated.Value is created once
  // and read as a plain value in render — the shape the hooks lint rules want.
  const [scale] = useState(() => new Animated.Value(1));
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [reduce, scale]);

  const animate = (toValue: number, duration: number) => {
    if (reduce) return;
    scale.stopAnimation();
    Animated.timing(scale, {
      toValue,
      duration,
      useNativeDriver: true,
      isInteraction: false,
      easing: EASE_OUT,
    }).start();
  };

  return {
    animatedStyle: { transform: [{ scale }] },
    onPressIn: () => animate(targetScale, DURATIONS.pressIn),
    onPressOut: () => animate(1, DURATIONS.pressOut),
  };
}
