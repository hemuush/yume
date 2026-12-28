import { useLayoutEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { homeInk } from '@/theme/ink';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** A ring that fills clockwise from the top. Decorative: the row says the same in words. */
export function GoalRing({ percent, color, size = 64 }: { percent: number; color: string; size?: number }) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(100, percent)) / 100) * circumference;
  // Sweeps in when it first appears, alongside the month dial, then glides to each new figure.
  const reduceMotion = useReduceMotion();
  const drawn = useSharedValue(reduceMotion ? filled : 0);
  const opened = useRef(false);
  useLayoutEffect(() => {
    const duration = opened.current ? DURATIONS.spendGlide : DURATIONS.ringDraw;
    if (filled > 0) opened.current = true;
    drawn.set(reduceMotion ? filled : withTiming(filled, timing(duration)));
  }, [filled, reduceMotion, drawn]);
  const sweep = useAnimatedProps(() => ({
    strokeDashoffset: circumference - drawn.get(),
    // A round cap would leave a dot at an empty ring.
    strokeOpacity: drawn.get() > 0.5 ? 1 : 0,
  }));
  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={homeInk.rest} strokeWidth={stroke} fill="none" />
        {filled > 0 && (
          <AnimatedCircle
            animatedProps={sweep}
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>
    </View>
  );
}
