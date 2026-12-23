import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';

/** The height of a tile, near enough to size the soft edge. */
const TILE = 76;
/** How far the top of the colour fades, so it never draws a line through the words over it. */
const SOFT = 14;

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
  const share = Math.min(1, Math.max(0, level));
  const value = useDrawnValue(animKey, share);
  // The fade is measured on the drawn height, which the scale below makes `share` of the tile.
  const fade = share >= 1 ? 0 : Math.min(0.6, SOFT / (TILE * Math.max(share, 0.01)));
  const height = useAnimatedStyle(() => ({ transform: [{ scaleY: value.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: 'bottom' }, height]}
    >
      <LinearGradient
        colors={[fade > 0 ? `${color}00` : color, color]}
        locations={[0, Math.max(fade, 0.001)]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}
