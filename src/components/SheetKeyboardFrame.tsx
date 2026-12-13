import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle, LayoutChangeEvent } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';

// Keep keyboard movement outside the sheet surface. Android modal windows
// can change size after the first layout, including during keyboard dismissal.
export function SheetKeyboardFrame({
  children,
  style,
  windowBottom,
  restingPadding,
  followKeyboard,
}: {
  children: ReactNode;
  style: StyleProp<ViewStyle>;
  windowBottom: number;
  restingPadding: number;
  followKeyboard: boolean;
}) {
  const { height: imeHeight } = useReanimatedKeyboardAnimation();
  const frameBottom = useSharedValue(0);
  // Always write the resting value. Disabling an animated style mid-close can
  // leave its last native padding in place even after keyboardDidHide.
  const keyboardStyle = useAnimatedStyle(() => {
    const uncovered = Math.max(0, windowBottom - (frameBottom.get() || windowBottom));
    return { paddingBottom: followKeyboard ? Math.max(0, -imeHeight.get() - uncovered) : restingPadding };
  });
  const measureFrame = (event: LayoutChangeEvent) => {
    const { y, height: frameHeight } = event.nativeEvent.layout;
    frameBottom.set(y + frameHeight);
  };
  return (
    <Reanimated.View
      testID="sheet-keyboard-frame"
      pointerEvents="box-none"
      onLayout={measureFrame}
      style={[style, keyboardStyle]}
    >
      {children}
    </Reanimated.View>
  );
}
