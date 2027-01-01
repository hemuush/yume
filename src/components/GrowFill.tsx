import { I18nManager, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';

/**
 * The filled part of a bar. It is always the whole bar long and slides in from the leading edge, so its end stays round at
 * any width; the track it lies in must clip it (`overflow: 'hidden'`).
 */
export function GrowFill({
  animKey,
  pct,
  style,
}: {
  /** Which bar this is, e.g. `loan:<id>` — see useDrawnValue. */
  animKey: string;
  /** 0-100. */
  pct: number;
  style?: StyleProp<ViewStyle>;
}) {
  const value = useDrawnValue(animKey, Math.min(100, Math.max(0, pct)));
  const away = I18nManager.isRTL ? 1 : -1;
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: `${away * (100 - value.value)}%` as const }],
  }));
  return <Animated.View style={[style, { width: '100%' }, animatedStyle]} />;
}
