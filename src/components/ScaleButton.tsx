import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { usePressScale } from '@/hooks/usePressScale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** One native transform for the entire button, including its fill and shadow. */
export function ScaleButton({
  style,
  onPressIn: callerPressIn,
  ...props
}: Omit<PressableProps, 'style' | 'onPressOut'> & { style?: StyleProp<ViewStyle> }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <AnimatedPressable
      {...props}
      style={[style, animatedStyle]}
      onPressIn={(event) => {
        onPressIn();
        callerPressIn?.(event);
      }}
      onPressOut={onPressOut}
    />
  );
}
