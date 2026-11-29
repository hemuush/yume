import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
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
  /** Fade in when this view first appears; false shows it at once. */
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
  coverOpacity = 0.4,
  duration = MOTION.quick,
  children,
  ...rest
}: Props) {
  const reduce = useReduceMotion();
  const [showCover, setShowCover] = useState(() => play && !reduce);
  const cover = useSharedValue(showCover ? coverOpacity : 0);
  useEffect(() => {
    if (!showCover) return;
    if (reduce || !play) {
      setShowCover(false);
      return;
    }
    cover.set(
      withTiming(0, { duration, easing: MOTION.ease }, (finished) => {
        if (finished) runOnJS(setShowCover)(false);
      })
    );
    return () => cancelAnimation(cover);
  }, [cover, duration, play, reduce, showCover]);
  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.get() }));
  return (
    <Animated.View {...rest}>
      {children}
      {showCover && play && !reduce && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: coverColor ?? theme.colors.background },
            coverStyle,
          ]}
        />
      )}
    </Animated.View>
  );
}
