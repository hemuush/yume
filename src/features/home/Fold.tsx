import { useEffect, type ReactNode } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';

const UNFOLD_MS = 420;
const FOLD_MS = 170;
const STEP_MS = 90;
/** Folded away under its top edge, in degrees. */
const FOLDED = 86;

/** A row that unfolds from its top edge as it appears and folds back when `open` goes. Reduced motion shows it flat. */
export function Fold({
  open = true,
  order = 0,
  children,
}: {
  open?: boolean;
  order?: number;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const t = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    const to = open ? 1 : 0;
    if (reduce) {
      t.set(1);
      return;
    }
    t.set(
      open
        ? withDelay(
            order * STEP_MS,
            withTiming(to, { duration: UNFOLD_MS, easing: Easing.out(Easing.back(1.2)) })
          )
        : withTiming(to, { duration: FOLD_MS, easing: Easing.in(Easing.quad) })
    );
    return () => cancelAnimation(t);
  }, [open, order, reduce, t]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, t.value * 2)),
    transform: [{ perspective: 560 }, { rotateX: `${-(1 - t.value) * FOLDED}deg` }],
  }));
  return <Animated.View style={[{ transformOrigin: '50% 0%' }, style]}>{children}</Animated.View>;
}
