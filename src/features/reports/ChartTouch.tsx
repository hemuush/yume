import { useMemo } from 'react';
import { useStableCallback } from '@/hooks/useStableCallback';
import { PanResponder, Pressable, View, type PressableProps } from 'react-native';

// A tap commits on release. Only horizontal scrubbing takes over from the
// pressable, leaving vertical gestures to the screen's scroll view.
export function ChartTouch({ onPick, ...props }: PressableProps & { onPick: (x: number) => void }) {
  const pick = useStableCallback(onPick);
  const gesture = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          Math.abs(g.dx) > 5 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderGrant: (e) => pick(e.nativeEvent.locationX),
        onPanResponderMove: (e) => pick(e.nativeEvent.locationX),
        onPanResponderTerminationRequest: () => true,
      }),
    [pick]
  );
  return (
    <View {...gesture.panHandlers}>
      <Pressable {...props} onPress={(e) => onPick(e.nativeEvent.locationX)} />
    </View>
  );
}
