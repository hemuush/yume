import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PanResponder } from 'react-native';
import {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withTiming,
  runOnJS,
  cancelAnimation,
} from 'react-native-reanimated';
import { MOTION, timing } from '@/lib/animation';
import { haptics } from '@/lib/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** What the month card shows for one period. */
export interface HeroContent {
  spendingTrend?: {
    daily: { date: string; totalMinor: number }[];
    today: string;
    mode?: 'week' | 'month';
  } | null;
  incomeMinor: number;
  spentMinor: number;
  /** Net moved into savings accounts this period (negative = more came out). */
  savingsMinor: number;
  /** What's free to use: what carried over from earlier months, plus income − spent − savings. */
  surplusMinor: number;
  /**
   * Left over from (or, when negative, owed from) all the months before this period — already inside
   * surplusMinor.
   */
  carryMinor: number;
  /**
   * EMIs and bills still to pay this month (null outside the current month; 0 = none). The headline is free to use minus
   * this.
   */
  dueMinor: number | null;
  /** Which period these figures are for: a new period remounts the rolling figures instead of rolling them. */
  periodKey: string;
  todaySpentMinor?: number | null;
  billDays?: number[];
  streakDays?: number | null;
  savedExpenseIds?: string[];
  today?: { spentMinor: number; goalMinor: number } | null;
  pace?: { projectedMinor: number; byLabel: string } | null;
}

/** How far a horizontal drag must travel before letting go changes the period. */
const SWIPE_STEP_PX = 60;
/** From one month to another the ring turns over like a coin: a quarter turn away, then back with the new month on it. */
const TURN_OUT_MS = 200;
const TURN_IN_MS = 620;
/** How far a sideways drag turns the ring, per dp, and at most. */
const DRAG_TURN = 0.55;
const DRAG_TURN_MAX = 62;

/**
 * How the month turns its page. `displayed` lags the figures it is given: when the period changes the ring turns away
 * (`turn`) and the old words fade, then the new figures land, the ring comes round with them and their words fade in, and
 * `onPeriodDisplayed` is told which period is on show. A sideways drag on the card steps the period (`panHandlers`),
 * following the finger and settling back. Under reduced motion nothing slides.
 */
export function useHeroTurn({
  periodKey,
  todaySpentMinor,
  billDays,
  streakDays,
  savedExpenseIds,
  direction,
  incomeMinor,
  spentMinor,
  savingsMinor,
  surplusMinor,
  carryMinor,
  dueMinor,
  today,
  pace,
  spendingTrend,
  onPeriodDisplayed,
  canStepForward,
  onStep,
}: HeroContent & {
  /** The way the period stepped: +1 forward, -1 back, 0 a plain fade. */
  direction: -1 | 0 | 1;
  onPeriodDisplayed?: (key: string) => void;
  canStepForward: boolean;
  /** -1 for the period before, 1 for the one after. */
  onStep: (dir: -1 | 1) => void;
}) {
  const reduce = useReduceMotion();
  const tx = useSharedValue(0);
  const dragX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const turn = useSharedValue(0);
  const drag = useSharedValue(0);
  const displayedCallback = useRef(onPeriodDisplayed);
  useLayoutEffect(() => {
    displayedCallback.current = onPeriodDisplayed;
  }, [onPeriodDisplayed]);
  const todaySpent = today?.spentMinor;
  const todayGoal = today?.goalMinor;
  const paceProjected = pace?.projectedMinor;
  const paceLabel = pace?.byLabel;
  const trendDaily = spendingTrend?.daily;
  const trendToday = spendingTrend?.today;
  const trendMode = spendingTrend?.mode;

  const content = useMemo<HeroContent>(
    () => ({
      incomeMinor,
      spentMinor,
      savingsMinor,
      surplusMinor,
      carryMinor,
      dueMinor,
      periodKey,
      todaySpentMinor,
      billDays,
      streakDays,
      savedExpenseIds,
      spendingTrend:
        trendDaily && trendToday ? { daily: trendDaily, today: trendToday, mode: trendMode } : null,
      today:
        todaySpent != null && todayGoal != null ? { spentMinor: todaySpent, goalMinor: todayGoal } : null,
      pace:
        paceProjected != null && paceLabel != null
          ? { projectedMinor: paceProjected, byLabel: paceLabel }
          : null,
    }),
    [
      periodKey,
      todaySpentMinor,
      billDays,
      streakDays,
      savedExpenseIds,
      incomeMinor,
      spentMinor,
      savingsMinor,
      surplusMinor,
      carryMinor,
      dueMinor,
      todaySpent,
      todayGoal,
      paceProjected,
      paceLabel,
      trendDaily,
      trendToday,
      trendMode,
    ]
  );

  // Seed the first frame with the same object the layout effect sees. Keep
  // the outgoing dial, its markers and daily context together until commit.
  const [displayed, setDisplayed] = useState(content);
  const shownPeriodKey = useRef(periodKey);
  // Whether the ring is on show. From one month to another the ring turns over and the words fade; to or from a year,
  // which has no ring, the whole page fades (`whole` is 1).
  const shownRing = useRef(content.spendingTrend != null);
  const whole = useSharedValue(content.spendingTrend != null ? 0 : 1);
  const latestContent = useRef(content);
  useLayoutEffect(() => {
    if (latestContent.current === content) return;
    latestContent.current = content;
    if (shownPeriodKey.current === content.periodKey) {
      shownRing.current = content.spendingTrend != null;
      setDisplayed(content);
    }
  }, [content]);

  useLayoutEffect(() => {
    let active = true;
    if (shownPeriodKey.current === periodKey || reduce) {
      tx.value = 0;
      opacity.value = 1;
      turn.value = 0;
      shownPeriodKey.current = periodKey;
      shownRing.current = latestContent.current.spendingTrend != null;
      setDisplayed(latestContent.current);
      displayedCallback.current?.(periodKey);
      return;
    }
    whole.value = shownRing.current && latestContent.current.spendingTrend != null ? 0 : 1;
    const rings = whole.value === 0;
    const side = direction > 0 ? -1 : 1;
    const outX = direction > 0 ? -18 : direction < 0 ? 18 : 0;
    const inX = direction > 0 ? 18 : direction < 0 ? -18 : 0;
    const commit = () => {
      if (!active) return;
      shownPeriodKey.current = periodKey;
      shownRing.current = latestContent.current.spendingTrend != null;
      setDisplayed(latestContent.current);
      displayedCallback.current?.(periodKey);
      tx.value = inX;
      tx.value = withTiming(0, inCfg);
      opacity.value = withTiming(1, inCfg);
      if (rings) {
        turn.value = -90 * side;
        turn.value = withTiming(0, backCfg);
      }
    };
    // Built on the JS thread: the completion callback runs on the UI thread, where calling a JS helper like
    // `timing()` crashes the app. A config object can be captured into the worklet; a function call can't.
    const outCfg = timing(rings ? TURN_OUT_MS : MOTION.slideOut);
    const backCfg = { duration: TURN_IN_MS, easing: Easing.out(Easing.back(1.4)) };
    const inCfg = timing(MOTION.slideIn);
    opacity.value = withTiming(0, outCfg);
    if (rings) turn.value = withTiming(90 * side, { duration: TURN_OUT_MS, easing: Easing.in(Easing.quad) });
    tx.value = withTiming(outX, outCfg, (finished) => {
      if (!finished) return;
      runOnJS(commit)();
    });
    return () => {
      active = false;
      cancelAnimation(tx);
      cancelAnimation(opacity);
      cancelAnimation(turn);
    };
  }, [periodKey, direction, reduce, opacity, tx, turn, whole]);
  useEffect(() => {
    cancelAnimation(dragX);
    cancelAnimation(drag);
    if (reduce) {
      dragX.value = 0;
      drag.value = 0;
    }
    return () => {
      cancelAnimation(dragX);
      cancelAnimation(drag);
    };
  }, [reduce, dragX, drag]);

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (tx.value + dragX.value) * whole.value }],
    opacity: 1 - (1 - opacity.value) * whole.value,
  }));
  // The words that belong to a period: the month's name and the figures beside the ring.
  const nameStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }],
    opacity: opacity.value,
  }));
  // The week view turns its page as a whole.
  const rhythmSlideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value + dragX.value }],
    opacity: opacity.value,
  }));

  // The drag reads the latest props through refs — the responder itself is
  // created once (same "latest ref" pattern as useSwipeStep).
  const onStepRef = useRef(onStep);
  const canForwardRef = useRef(canStepForward);
  const reduceRef = useRef(reduce);
  useLayoutEffect(() => {
    onStepRef.current = onStep;
    canForwardRef.current = canStepForward;
    reduceRef.current = reduce;
  });
  // eslint-disable-next-line react-hooks/refs -- the refs are only read inside gesture callbacks, see useSwipeStep
  const [pan] = useState(() => {
    let turned = 0;
    const settle = (ms: number) => {
      dragX.value = reduceRef.current ? 0 : withTiming(0, timing(ms));
      drag.value = reduceRef.current ? 0 : withTiming(0, timing(ms * 2));
      turned = 0;
    };
    const step = (dir: -1 | 1) => {
      haptics.tap();
      // The page turn goes on from where the finger left the ring. If no page comes, it settles back.
      if (!reduceRef.current) {
        turn.value = turned;
        turn.value = withDelay(260, withTiming(0, timing(MOTION.draw)));
      }
      settle(MOTION.slideOut);
      drag.value = 0;
      onStepRef.current(dir);
    };
    return PanResponder.create({
      // Mostly-horizontal drags only — a vertical one is Home scrolling.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        if (reduceRef.current) return;
        const pastNewest = g.dx < 0 && !canForwardRef.current;
        dragX.value = g.dx * (pastNewest ? 0.22 : 0.9);
        turned = Math.max(-DRAG_TURN_MAX, Math.min(DRAG_TURN_MAX, dragX.value * DRAG_TURN));
        drag.value = turned;
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx > SWIPE_STEP_PX) {
          step(-1);
        } else if (g.dx < -SWIPE_STEP_PX && canForwardRef.current) {
          step(1);
        } else {
          if (g.dx < -SWIPE_STEP_PX) haptics.tap(); // bumped the newest period
          settle(MOTION.standard);
        }
      },
      onPanResponderTerminate: () => settle(MOTION.standard),
    });
  });

  return {
    displayed,
    slideStyle,
    nameStyle,
    rhythmSlideStyle,
    words: opacity,
    turn,
    drag,
    panHandlers: pan.panHandlers,
  };
}
