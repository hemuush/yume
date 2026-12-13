import { I18nManager, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';

// Keep the track layout fixed while the fill scales from its leading edge.
export function GrowFill({
  animKey,
  pct,
  style,
}: {
  /** Which bar this is, e.g. `loan:<id>` â€” see useDrawnValue. */
  animKey: string;
  /** 0-100. */
  pct: number;
  style?: StyleProp<ViewStyle>;
}) {
  const value = useDrawnValue(animKey, Math.min(100, Math.max(0, pct)));
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: value.value / 100 }] }));
  return (
    <Animated.View
      style={[style, { width: '100%', transformOrigin: I18nManager.isRTL ? 'right' : 'left' }, animatedStyle]}
    />
  );
}
