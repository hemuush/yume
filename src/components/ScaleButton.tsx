import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { usePressScale } from '@/hooks/usePressScale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** One native transform for the entire button, including its fill and shadow. */
export function ScaleButton({
  style,
  ...props
}: Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> & { style?: StyleProp<ViewStyle> }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <AnimatedPressable
      {...props}
      style={[style, animatedStyle]}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
    />
  );
}
