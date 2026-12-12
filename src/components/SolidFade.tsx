import { useLayoutEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { MOTION } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';

type Props = Omit<ComponentProps<typeof Animated.View>, 'children'> & {
  children?: ReactNode;
  /** Play the cover fade when enabled; false shows content at once. */
  play?: boolean;
  coverColor?: string;
  coverOpacity?: number;
  duration?: number;
};

/**
 * A partial cover keeps new content readable on its first frame and clears without moving the layout.
 * Android draws the card and its shadow at full opacity throughout.
 */
export function SolidFade({
  play = true,
  coverColor,
  coverOpacity = 0.18,
  duration = MOTION.quick,
  children,
  ...rest
}: Props) {
  const reduce = useReduceMotion();
  return (
    <Animated.View {...rest}>
      {children}
      {play && !reduce && (
        <FadeCover color={coverColor ?? theme.colors.background} opacity={coverOpacity} duration={duration} />
      )}
    </Animated.View>
  );
}

function FadeCover({ color, opacity, duration }: { color: string; opacity: number; duration: number }) {
  const [visible, setVisible] = useState(true);
  const cover = useSharedValue(opacity);
  useLayoutEffect(() => {
    cover.set(
      withTiming(0, { duration, easing: MOTION.ease }, (finished) => {
        if (finished) runOnJS(setVisible)(false);
      })
    );
    return () => cancelAnimation(cover);
  }, [cover, duration]);
  const style = useAnimatedStyle(() => ({ opacity: cover.get() }));
  return visible ? (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: color }, style]}
    />
  ) : null;
}
