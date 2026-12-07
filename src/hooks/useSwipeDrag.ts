import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PanResponder, PanResponderInstance } from 'react-native';
import { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { MOTION, timing } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** How far a horizontal drag must travel before letting go steps the period. */
const SWIPE_STEP_PX = 60;
/** How far the content slides out (and in from the other side) when a swipe steps. */
const SLIDE_PX = 72;
/** The slide out takes this long; the new content then slides in over `MOTION.standard`. */
const SLIDE_OUT_MS = 110;

/**
 * A drag for a block whose content is replaced by a swipe (Activity's list of a day, its period pill): the views carrying
 * `panHandlers` and `dragStyle` follow the finger (0.9, or 0.22 where there is nowhere to go) and fade a little as they
 * move. Letting go beyond 60px steps -1 (back) when swiped right, +1 (forward) when swiped left: the content slides
 * out and fades, the step happens, and the next content slides in from the other side. The stepping itself is the
 * caller's, so a swipe does exactly what the chevrons do. With reduce motion the step is immediate and nothing slides.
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
  useEffect(() => {
    live.current = { onStep, canStepForward, canStepBack, reduce };
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLayoutEffect(
    () => () => {
      if (timer.current === null) return;
      clearTimeout(timer.current);
      timer.current = null;
      dragX.value = 0;
    },
    [contextKey, dragX, reduce]
  );

  // The ref is only read inside gesture callbacks (see useSwipeStep).
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState<PanResponderInstance>(() => {
    const settle = (ms: number) => {
      dragX.value = live.current.reduce ? 0 : withTiming(0, timing(ms));
    };
    const step = (dir: -1 | 1) => {
      const { onStep: run, reduce: r } = live.current;
      haptics.tap();
      if (r) {
        dragX.value = 0;
        run(dir);
        return;
      }
      // Out the way the finger went, then in from the other side.
      dragX.value = withTiming(-dir * SLIDE_PX, timing(SLIDE_OUT_MS));
      timer.current = setTimeout(() => {
        timer.current = null;
        run(dir);
        dragX.value = dir * SLIDE_PX;
        dragX.value = withTiming(0, timing(MOTION.standard));
      }, SLIDE_OUT_MS);
    };
    return PanResponder.create({
      // Mostly-horizontal drags only: a vertical one is the list scrolling.
      // Not while a step is sliding out: a swipe then would cancel it, and the content is already leaving.
      onMoveShouldSetPanResponder: (_, g) =>
        !timer.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        const { canStepBack: b, canStepForward: f } = live.current;
        const stuck = (g.dx > 0 && !b) || (g.dx < 0 && !f);
        dragX.value = g.dx * (stuck ? 0.22 : 0.9);
      },
      onPanResponderRelease: (_, g) => {
        const { canStepBack: b, canStepForward: f } = live.current;
        if (g.dx > SWIPE_STEP_PX && b) step(-1);
        else if (g.dx < -SWIPE_STEP_PX && f) step(1);
        else {
          if (Math.abs(g.dx) > SWIPE_STEP_PX) haptics.tap();
          settle(MOTION.standard);
        }
      },
      // A started horizontal drag stays with this view; a vertical one never reaches it.
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => settle(MOTION.standard),
    });
  });

  const dragStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, Math.abs(dragX.value) / (SLIDE_PX * 1.4)) * 0.85,
    transform: [{ translateX: dragX.value }],
  }));
  return { panHandlers: pan.panHandlers, dragStyle };
}
