import { useEffect, useRef } from 'react';
import { cancelAnimation, SharedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { useReduceMotion } from './useReduceMotion';
import { onSettingsRestored } from '@/lib/dataEvents';

/** Retain only recent marks across screens. Restore can reuse an id for different data. */
const MAX_RECENT_MARKS = 512;
const lastShown = new Map<string, number>();
onSettingsRestored(() => lastShown.clear());

/**
 * A shared value for a bar, line or ring on the UI thread (smooth even while JavaScript is busy): it shows its value
 * at once (nothing draws in from empty), a key seen before keeps what it showed, a real change glides old to new,
 * and reduced motion goes straight to the end.
 */
export function useDrawnValue(
  key: string,
  target: number,
  duration: number = DURATIONS.standard
): SharedValue<number> {
  const reduce = useReduceMotion();
  const value = useSharedValue(reduce ? target : (lastShown.get(key) ?? target));
  const previous = useRef<{ key: string; target: number } | null>(null);
  useEffect(() => {
    const prior = previous.current;
    const sameMark = prior?.key === key;
    const from = sameMark ? prior.target : (lastShown.get(key) ?? target);
    previous.current = { key, target };
    lastShown.delete(key);
    lastShown.set(key, target);
    if (lastShown.size > MAX_RECENT_MARKS) lastShown.delete(lastShown.keys().next().value!);
    if (!prior && (reduce || from === target)) return;
    if (reduce || from === target) {
      value.value = target;
      return;
    }
    // A retargeted mark should continue from the frame it actually reached.
    if (!sameMark) value.value = from;
    value.value = withTiming(target, timing(duration));
    return () => cancelAnimation(value);
  }, [key, target, duration, reduce, value]);
  return value;
}
