import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';

/** Turns what it holds half way round each time `turns` goes up. */
export function HalfTurn({ turns, children }: { turns: number; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const [turn] = useState(() => new Animated.Value(turns));
  useEffect(() => {
    if (reduce) {
      turn.setValue(turns);
      return;
    }
    const glide = Animated.timing(turn, {
      toValue: turns,
      duration: DURATIONS.tabSwitch,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    glide.start();
    return () => glide.stop();
  }, [turns, reduce, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
}
