import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSwipeDrag } from '@/hooks/useSwipeDrag';

/** A block that follows a sideways drag and steps on release, mounted only with what it holds. */
export function SwipeView({
  onStep,
  canStepForward,
  canStepBack,
  contextKey,
  off = false,
  style,
  testID,
  children,
}: {
  onStep: (direction: -1 | 1) => void;
  canStepForward: boolean;
  canStepBack?: boolean;
  contextKey?: string;
  /** Nothing to step to here at all: the drag is left alone, so rows keep their taps. */
  off?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: React.ReactNode;
}) {
  const { panHandlers, dragStyle } = useSwipeDrag(onStep, canStepForward, canStepBack, contextKey);
  return (
    <Animated.View testID={testID} style={[style, dragStyle]} {...(off ? undefined : panHandlers)}>
      {children}
    </Animated.View>
  );
}
