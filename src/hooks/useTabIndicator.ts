import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, I18nManager, type LayoutChangeEvent } from 'react-native';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from './useReduceMotion';

export function useTabTrack() {
  const [width, setWidth] = useState(0);
  return { width, onLayout: (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width) };
}

/** Equal-width tabs. Resize in place, animate only a change of selection. */
export function useTabIndicator(width: number, index: number, count: number, inset: number, gap = 0) {
  const reduce = useReduceMotion();
  const [x] = useState(() => new Animated.Value(0));
  const stride = count ? (width - inset * 2 + gap) / count : 0;
  const ready = index >= 0 && stride > gap;
  const previousStride = useRef(0);
  useLayoutEffect(() => {
    const resized = previousStride.current !== stride;
    previousStride.current = ready ? stride : 0;
    if (!ready) return;
    const toValue = (I18nManager.isRTL ? -1 : 1) * index * stride;
    if (resized || reduce) {
      x.setValue(toValue);
      return;
    }
    Animated.timing(x, {
      toValue,
      duration: DURATIONS.tabSwitch,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    }).start();
    return () => x.stopAnimation();
  }, [index, ready, reduce, stride, x]);
  return ready ? { width: stride - gap, transform: [{ translateX: x }] } : null;
}
