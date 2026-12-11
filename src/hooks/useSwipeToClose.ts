import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
} from 'react-native';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from './useReduceMotion';

/** Dragged this far (dp) or flung this fast (dp/ms) downward, a sheet lets go. */
const CLOSE_DISTANCE = 90;
const CLOSE_VELOCITY = 0.8;

/** Whether a move is a downward swipe the sheet should take: mostly vertical, and only while its content is at the top. */
export function claimsSwipe(enabled: boolean, scrollY: number, dx: number, dy: number): boolean {
  return enabled && scrollY <= 1 && dy > 8 && dy > Math.abs(dx) * 1.5;
}

export function shouldCloseOnRelease(dy: number, vy: number): boolean {
  return dy > CLOSE_DISTANCE || (dy > 20 && vy > CLOSE_VELOCITY);
}

/**
 * Swipe a bottom sheet down to close it from anywhere on it: put `panHandlers` on the whole sheet surface, add `drag` to
 * its translateY and call `onScroll` from any scroll view inside. A mostly-vertical downward drag is taken (before the
 * scroll view or a button can have it) only while that content is at its top, so scrolling a long sheet back up still
 * works and taps are left alone. The sheet follows the finger, and on release either slides out and closes or settles
 * back. Reopening puts the sheet back in place before it is drawn.
 */
export function useSwipeToClose({
  enabled,
  onClose,
  visible,
}: {
  enabled: boolean;
  onClose: () => void;
  visible: boolean;
}) {
  const [drag] = useState(() => new Animated.Value(0));
  const reduce = useReduceMotion();
  const latest = useRef({ enabled, onClose, reduce });
  const scrollY = useRef(0);
  const sheetHeight = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissal = useRef(0);
  const invalidateDismissal = useCallback(() => {
    dismissal.current++;
  }, []);
  useLayoutEffect(() => {
    latest.current = { enabled, onClose, reduce };
  }, [enabled, onClose, reduce]);

  useLayoutEffect(() => {
    if (visible) drag.setValue(0);
    return () => {
      invalidateDismissal();
      drag.stopAnimation();
      if (settle.current != null) clearTimeout(settle.current);
    };
  }, [drag, invalidateDismissal, visible]);

  // The ref is only read in the handlers, later, on touch: the safe "latest ref" pattern.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    const clearSettle = () => {
      if (settle.current != null) clearTimeout(settle.current);
      settle.current = null;
    };
    const restorePosition = () => {
      clearSettle();
      if (latest.current.reduce) drag.setValue(0);
      else
        Animated.timing(drag, {
          toValue: 0,
          duration: DURATIONS.quick,
          easing: EASE_OUT,
          useNativeDriver: true,
        }).start();
    };
    const close = () => {
      if (!latest.current.enabled) {
        restorePosition();
        return;
      }
      // A parent can refuse dismissal while a save starts. Return to rest if it keeps the sheet open.
      settle.current = setTimeout(restorePosition, DURATIONS.standard + 50);
      latest.current.onClose();
    };
    return PanResponder.create({
      // Capture, so it wins over the scroll view and buttons inside; only when the content is at its top.
      onMoveShouldSetPanResponderCapture: (_, g) =>
        claimsSwipe(latest.current.enabled, scrollY.current, g.dx, g.dy),
      onPanResponderGrant: () => {
        invalidateDismissal();
        clearSettle();
        drag.stopAnimation();
      },
      onPanResponderMove: (_, g) => {
        if (!latest.current.reduce) drag.setValue(Math.max(0, g.dy));
      },
      onPanResponderRelease: (_, g) => {
        if (!shouldCloseOnRelease(g.dy, g.vy) || !latest.current.enabled) {
          restorePosition();
        } else if (latest.current.reduce) {
          close();
        } else {
          const release = ++dismissal.current;
          Animated.timing(drag, {
            toValue: Math.max(700, sheetHeight.current + 24, g.dy),
            duration: DURATIONS.quick,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished && release === dismissal.current) close();
          });
        }
      },
      onPanResponderTerminate: restorePosition,
    });
  });

  return {
    drag,
    panHandlers: responder.panHandlers,
    onLayout: (e: LayoutChangeEvent) => {
      if (e.nativeEvent.layout.height > 0) sheetHeight.current = e.nativeEvent.layout.height;
    },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
    },
  };
}
