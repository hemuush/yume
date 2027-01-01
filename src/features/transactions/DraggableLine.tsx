import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { ReactNode, useRef, useLayoutEffect, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  type GestureResponderEvent,
  type PanResponderInstance,
} from 'react-native';
import { softTint } from '@/components/softTint';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Each row has one value for its whole life, for making room and for following the finger. Swapping in another value
 * when it was lifted left a row that had made room before stuck where it was: the native side kept driving it.
 *
 * The row is moved by its bubbling touch events, which keep coming whoever the responder is. Once the line is lifted it
 * also takes the responder on the first move: that is what stops Android's list from taking the touch for a scroll
 * (which cancels it and drops the line back) before the screen has re-rendered with scrolling off.
 */
export function DraggableLine({
  lifted,
  shift,
  onHeight,
  onMove,
  onEnd,
  onCancel,
  children,
}: {
  lifted: boolean;
  /** How far this line makes room for the lifted one (px, + down). */
  shift: number;
  onHeight: (height: number) => void;
  onMove: (dy: number) => void;
  onEnd: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const [offset] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => {
    // A drop already moves the row in layout. Clear the transform in that same frame.
    if (reduce || !shift || lifted) {
      offset.setValue(shift);
      return;
    }
    const move = Animated.timing(offset, {
      toValue: shift,
      duration: DURATIONS.quick,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    move.start();
    return () => move.stop();
  }, [shift, lifted, reduce, offset]);
  const touch = useRef<{ id: GestureResponderEvent['nativeEvent']['identifier']; startY: number } | null>(
    null
  );
  const held = useRef(lifted);
  useLayoutEffect(() => {
    held.current = lifted;
  }, [lifted]);
  // The ref is only read inside gesture callbacks (see useSwipeDrag).
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState<PanResponderInstance>(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => held.current,
      onPanResponderTerminationRequest: () => false,
    })
  );

  return (
    <Animated.View
      {...pan.panHandlers}
      onTouchStart={({ nativeEvent }) => {
        if (nativeEvent.touches.length === 1) {
          touch.current = { id: nativeEvent.identifier, startY: nativeEvent.pageY };
        }
      }}
      onTouchMove={({ nativeEvent }) => {
        const start = touch.current;
        if (!lifted || !start) return;
        const finger = nativeEvent.touches.find(({ identifier }) => identifier === start.id);
        if (!finger) return;
        const moved = finger.pageY - start.startY;
        offset.setValue(moved);
        onMove(moved);
      }}
      onTouchEnd={({ nativeEvent }) => {
        const id = touch.current?.id;
        if (nativeEvent.touches.some(({ identifier }) => identifier === id)) return;
        touch.current = null;
        if (lifted) onEnd();
      }}
      onTouchCancel={() => {
        touch.current = null;
        if (lifted) onCancel();
      }}
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={[
        styles.tile,
        lifted && styles.lifted,
        { transform: [{ translateY: offset }, { scale: lifted && !reduce ? 1.02 : 1 }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // The colour of the tile it stands on.
    tile: { borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface },
    lifted: {
      // Not zIndex on Android: changing it moves the native view among its siblings, which cancels the touch holding it.
      // Elevation draws the line on top without moving it.
      ...Platform.select({ android: { elevation: 8 }, default: { zIndex: 2 } }),
      // The hairline edge is what shows on the dark page, where a shadow does not.
      boxShadow: `0px 0px 0px 1px ${theme.colors.borderSoft}, 0px 10px 24px ${softTint(theme.colors.onFlat, 0.18)}`,
    },
  })
);
