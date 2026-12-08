import { useLayoutEffect, useRef, useState } from 'react';
import { PanResponder, PanResponderInstance } from 'react-native';
import { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { MOTION, timing } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** How far a horizontal drag must travel before letting go steps the period. */
const SWIPE_STEP_PX = 60;
const SWIPE_FLICK_PX = 24;
const SWIPE_VELOCITY = 0.55;
const DRAG_LIMIT = 72;

/**
 * A drag for a block whose content is replaced by a swipe (Activity's list of a day, its period pill): the views carrying
 * `panHandlers` and `dragStyle` follow the finger with resistance at an edge. A committed drag or flick steps
 * immediately, and the next content settles in from a short offset. The swipe uses the same step as the chevrons.
 * With reduced motion, the gesture changes the selection without moving the content.
 */
export function useSwipeDrag(
  onStep: (direction: -1 | 1) => void,
  canStepForward: boolean,
  canStepBack = true,
  contextKey?: string
) {
  const dragX = useSharedValue(0);
  const reduce = useReduceMotion();
  const live = useRef({ onStep, canStepForward, canStepBack, reduce });
  const gesture = useRef<'active' | 'cancelled' | null>(null);
  useLayoutEffect(() => {
    if (gesture.current === 'active') {
      gesture.current = 'cancelled';
      dragX.value = 0;
    }
    if (reduce) dragX.value = 0;
  }, [contextKey, dragX, reduce]);
  useLayoutEffect(() => {
    live.current = { onStep, canStepForward, canStepBack, reduce };
  });

  // The ref is only read inside gesture callbacks (see useSwipeStep).
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState<PanResponderInstance>(() => {
    const settle = (ms: number) => {
      dragX.value = live.current.reduce ? 0 : withTiming(0, timing(ms));
    };
    const step = (dir: -1 | 1) => {
      const { onStep: run, reduce: r } = live.current;
      haptics.tap();
      run(dir);
      if (!r) {
        dragX.value = dir * 16;
      }
      settle(MOTION.slideIn);
    };
    return PanResponder.create({
      // Mostly-horizontal drags only: a vertical one is the list scrolling.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => {
        gesture.current = 'active';
      },
      onPanResponderMove: (_, g) => {
        if (live.current.reduce || gesture.current === 'cancelled') return;
        const { canStepBack: b, canStepForward: f } = live.current;
        const stuck = (g.dx > 0 && !b) || (g.dx < 0 && !f);
        dragX.value = Math.max(-DRAG_LIMIT, Math.min(DRAG_LIMIT, g.dx * (stuck ? 0.22 : 0.9)));
      },
      onPanResponderRelease: (_, g) => {
        const stale = gesture.current === 'cancelled';
        gesture.current = null;
        if (stale) {
          settle(MOTION.quick);
          return;
        }
        const { canStepBack: b, canStepForward: f } = live.current;
        const flick = Math.abs(g.dx) > SWIPE_FLICK_PX && Math.sign(g.dx) * g.vx > SWIPE_VELOCITY;
        const committed = Math.abs(g.dx) > SWIPE_STEP_PX || flick;
        if (committed && g.dx > 0 && b) step(-1);
        else if (committed && g.dx < 0 && f) step(1);
        else {
          if (committed) haptics.tap();
          settle(MOTION.quick);
        }
      },
      // A started horizontal drag stays with this view; a vertical one never reaches it.
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        gesture.current = null;
        settle(MOTION.quick);
      },
    });
  });

  const dragStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.value }],
  }));
  return { panHandlers: pan.panHandlers, dragStyle };
}
