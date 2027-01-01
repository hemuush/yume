import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';

/** A fold's arrow: down when shut, and it turns over as the section opens. */
export function FoldChevron({ open, size, color }: { open: boolean; size: number; color: string }) {
  const reduce = useReduceMotion();
  const [turn] = useState(() => new Animated.Value(open ? 1 : 0));
  useEffect(() => {
    if (reduce) {
      turn.setValue(open ? 1 : 0);
      return;
    }
    const glide = Animated.timing(turn, {
      toValue: open ? 1 : 0,
      duration: DURATIONS.standard,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    glide.start();
    return () => glide.stop();
  }, [open, reduce, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Feather name="chevron-down" size={size} color={color} />
    </Animated.View>
  );
}
