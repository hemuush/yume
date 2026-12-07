import { ReactNode, useRef } from 'react';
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
        { transform: lifted ? [{ translateY: dy }, { scale: 1.02 }] : [{ translateY: shift }] },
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
