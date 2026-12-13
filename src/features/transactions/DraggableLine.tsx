import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { ReactNode, useRef, useLayoutEffect, useState } from 'react';
import { Animated, StyleSheet, type GestureResponderEvent } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The row's Pressable keeps the original touch after long press. Follow its bubbling touch events
 * instead of asking a second responder to take over mid-gesture.
 */
export function DraggableLine({
  lifted,
  shift,
  dy,
  onHeight,
  onMove,
  onEnd,
  onCancel,
  children,
}: {
  lifted: boolean;
  /** How far this line makes room for the lifted one (px, + down). */
  shift: number;
  dy: Animated.Value;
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

  return (
    <Animated.View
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
        const offset = finger.pageY - start.startY;
        dy.setValue(offset);
        onMove(offset);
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
        { transform: lifted ? [{ translateY: dy }, { scale: reduce ? 1 : 1.02 }] : [{ translateY: offset }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: { borderRadius: 16, backgroundColor: theme.colors.home.surface },
    lifted: {
      zIndex: 2,
      boxShadow: '0px 10px 24px rgba(16,32,51,0.18)',
    },
  })
);
