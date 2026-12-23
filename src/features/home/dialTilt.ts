import { useCallback, useEffect, useMemo } from 'react';
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** The furthest a finger leans the ring, in degrees, and how far it leans to a day that is picked. */
const TOUCH = 17;
const NOD = 15;
/** The ring lies this far back as Home opens, and as it scrolls away. */
const LYING = 66;
const SCROLLED = 46;
const PERSPECTIVE = 640;
const SPRING = { damping: 13, stiffness: 150, mass: 0.9 } as const;

/** The ring as a body in space: how far it leans back (`x`) and to the side (`y`), in degrees. */
export interface Tilt {
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** The page turn: a quarter turn away with the old month, and back from the other side with the new one. */
  turn: SharedValue<number>;
  /** A sideways drag on the month, in degrees. */
  drag: SharedValue<number>;
}

/** The ring's own lean, which follows a finger and springs back flat. Reduced motion keeps it flat. */
export function useTilt(turn: SharedValue<number>, drag: SharedValue<number>) {
  const reduce = useReduceMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const tilt = useMemo<Tilt>(() => ({ x, y, turn, drag }), [x, y, turn, drag]);
  useEffect(() => {
    if (reduce) {
      x.set(0);
      y.set(0);
    }
    return () => {
      cancelAnimation(x);
      cancelAnimation(y);
    };
  }, [reduce, x, y]);
  /** Lean towards a point on the ring, each way from -1 to 1. */
  const press = useCallback(
    (px: number, py: number) => {
      if (reduce) return;
      x.set(withSpring(-py * TOUCH, SPRING));
      y.set(withSpring(px * TOUCH, SPRING));
    },
    [reduce, x, y]
  );
  const release = useCallback(() => {
    if (reduce) return;
    x.set(withSpring(0, SPRING));
    y.set(withSpring(0, SPRING));
  }, [reduce, x, y]);
  /** Lean to a direction round the ring for a moment, then settle. */
  const nod = useCallback(
    (angle: number, by = NOD) => {
      if (reduce) return;
      const there = { duration: 180, easing: Easing.out(Easing.quad) };
      x.set(withSequence(withTiming(-Math.sin(angle) * by, there), withDelay(160, withSpring(0, SPRING))));
      y.set(withSequence(withTiming(Math.cos(angle) * by, there), withDelay(160, withSpring(0, SPRING))));
    },
    [reduce, x, y]
  );
  return { tilt, press, release, nod };
}

/** How the ring lies as Home opens: from flat on its back to upright, a little past it, and still. */
export function standing(clock: number): number {
  'worklet';
  const t = Math.min(1, Math.max(0, clock / 1050));
  return LYING * Math.pow(1 - t, 3) * Math.cos(t * 3.6);
}

/** How far the ring lies back when Home has scrolled by `y`. */
export function lyingBack(y: number): number {
  'worklet';
  return SCROLLED * Math.min(1, Math.max(0, (y - 20) / 210));
}

/**
 * One layer of the ring, `depth` dp above the page. React Native draws every view flat, so a layer that stands higher
 * is moved sideways by as much as it would be seen to: that is what parts the layers as the ring leans.
 */
export function layerAt(x: number, y: number, depth: number) {
  'worklet';
  const rad = Math.PI / 180;
  return [
    { perspective: PERSPECTIVE },
    { translateX: depth * Math.sin(y * rad) },
    { translateY: -depth * Math.sin(x * rad) },
    { rotateX: `${x}deg` },
    { rotateY: `${y}deg` },
  ];
}
