import * as ExpoRouter from 'expo-router';
import { useMemo, type RefObject } from 'react';
import { useReduceMotion } from './useReduceMotion';
import { useStableCallback } from './useStableCallback';

// Resolved once: a test's partial expo-router mock may not include it, and then this is a no-op.
const useScrollToTop: (ref: RefObject<unknown>) => void =
  (ExpoRouter.useScrollToTop as ((ref: RefObject<unknown>) => void) | undefined) ?? (() => {});

/** Re-tapping the tab you're already on scrolls its list back to the top, as Android users expect. */
type TabContent =
  | { scrollTo: (options: { y: number; animated: boolean }) => void }
  | { scrollToOffset: (options: { offset: number; animated: boolean }) => void };

export function useTabScrollToTop(ref: RefObject<TabContent | null>): void {
  const reduce = useReduceMotion();
  // Router handles focus and cancelled presses. Its default scroll command always animates.
  const scrollToTop = useStableCallback(() => {
    const view = ref.current;
    if (!view) return;
    if ('scrollToOffset' in view) view.scrollToOffset({ offset: 0, animated: !reduce });
    else view.scrollTo({ y: 0, animated: !reduce });
  });
  const target = useMemo(() => ({ current: { scrollToTop } }), [scrollToTop]);
  useScrollToTop(target);
}
