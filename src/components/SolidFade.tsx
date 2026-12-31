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
  duration?: number;
};

/** Faint enough that what is under it reads from the first frame. */
const COVER_OPACITY = 0.18;

/**
 * A partial cover keeps new content readable on its first frame and clears without moving the layout.
 */
export function SolidFade({ play = true, coverColor, duration = MOTION.quick, children, ...rest }: Props) {
  const reduce = useReduceMotion();
  return (
    <Animated.View {...rest}>
      {children}
      {play && !reduce && <FadeCover color={coverColor ?? theme.colors.background} duration={duration} />}
    </Animated.View>
  );
}

function FadeCover({ color, duration }: { color: string; duration: number }) {
  const [visible, setVisible] = useState(true);
  const cover = useSharedValue(COVER_OPACITY);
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
