import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';

/** The part of a tile that is still full, from its bottom edge up: it glides down as money is spent. Decorative. */
export function LevelFill({
  animKey,
  level,
  color,
}: {
  /** Which tile this is (see useDrawnValue). */
  animKey: string;
  /** 0-1. */
  level: number;
  color: string;
}) {
  const value = useDrawnValue(animKey, Math.min(1, Math.max(0, level)));
  const height = useAnimatedStyle(() => ({ transform: [{ scaleY: value.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: color, transformOrigin: 'bottom' }, height]}
    />
  );
}
