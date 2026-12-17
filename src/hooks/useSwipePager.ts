import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, PanResponder, PanResponderInstance } from 'react-native';
import { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { MOTION, timing } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** How far a horizontal drag must travel before letting go moves to the next page. */
export const PAGER_STEP_PX = 56;
/** How long the row stays slid across waiting for the next period before it gives up and slides back. */
export const PAGER_GIVE_UP_MS = 5000;

/** Which way a drag that ended `dx` away goes: -1 back, 1 forward, 0 stays. */
export function pagerDirection(dx: number, canBack: boolean, canForward: boolean): -1 | 0 | 1 {
  if (dx > PAGER_STEP_PX && canBack) return -1;
  if (dx < -PAGER_STEP_PX && canForward) return 1;
  return 0;
}

/**
 * A pager that follows the finger: the row of three pages (before, now, after) moves with the drag, and letting go far
 * enough finishes the slide, then steps. The row stays slid across until the new period has landed (`periodKey`
 * changes), so the page that came in is the one on screen while the data loads, not the old one flashing back.
 * Mostly-horizontal drags only: a vertical one is the list scrolling. Past the newest or oldest page the drag resists.
 */
export function useSwipePager({
  onStep,
  canBack,
  canForward,
  periodKey,
}: {
  onStep: (direction: -1 | 1) => void;
  canBack: boolean;
  canForward: boolean;
  periodKey: string;
}) {
  const width = useRef(0);
  const dragX = useSharedValue(0);
  const reduce = useReduceMotion();
  const live = useRef({ onStep, canBack, canForward, reduce });
  useLayoutEffect(() => {
    live.current = { onStep, canBack, canForward, reduce };
  });
  // Back in place, with no animation, once the period it stepped to has landed.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const next = event.nativeEvent.layout.width;
      if (next === width.current) return;
      if (width.current) {
        dragX.set(0);
        if (timer.current) clearTimeout(timer.current);
      }
      width.current = next;
    },
    [dragX]
  );
  useLayoutEffect(() => {
    dragX.set(0);
    if (timer.current) clearTimeout(timer.current);
  }, [periodKey, reduce, dragX]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  // The ref is only read inside gesture callbacks.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState<PanResponderInstance>(() => {
    const back = () => {
      dragX.value = live.current.reduce ? 0 : withTiming(0, timing(MOTION.standard));
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => {
        if (timer.current) clearTimeout(timer.current);
      },
      onPanResponderMove: (_, g) => {
        const w = width.current;
        const { canBack: b, canForward: f, reduce: r } = live.current;
        if (r || !w) return;
        const resisted = (g.dx > 0 && !b) || (g.dx < 0 && !f);
        dragX.value = Math.max(-w, Math.min(w, g.dx * (resisted ? 0.22 : 1)));
      },
      onPanResponderRelease: (_, g) => {
        const w = width.current;
        const { canBack: b, canForward: f, reduce: r, onStep: step } = live.current;
        const dir = pagerDirection(g.dx, b, f);
        if (!dir) {
          if (Math.abs(g.dx) > PAGER_STEP_PX) haptics.tap();
          back();
          return;
        }
        haptics.tap();
        // Finish the slide, and step in the same breath: the row stays across until the new period lands.
        dragX.value = r || !w ? 0 : withTiming(-dir * w, timing(MOTION.standard));
        // If the new period never lands (a failed load), slide back rather than leave the neighbour page there.
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(back, PAGER_GIVE_UP_MS);
        step(dir);
      },
      // Once this drag has started nothing else (the day swipe around it) may take it over.
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: back,
    });
  });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dragX.value }] }));
  return { panHandlers: pan.panHandlers, rowStyle, onLayout };
}
