import { useEffect, useRef, useState } from 'react';
import { Animated, type TextProps } from 'react-native';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { Text } from './Text';

const AnimatedText = Animated.createAnimatedComponent(Text);

/** Words that show at once; new ones in their place fade in briefly, so the change is noticed. */
export function FadingText({ text, style, ...rest }: Omit<TextProps, 'children'> & { text: string }) {
  const reduce = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const shown = useRef(text);
  useEffect(() => {
    if (shown.current === text) return;
    shown.current = text;
    if (reduce) return;
    opacity.setValue(0.2);
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: DURATIONS.grow,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    fade.start();
    return () => {
      fade.stop();
      opacity.setValue(1);
    };
  }, [text, reduce, opacity]);
  return (
    <AnimatedText style={[style, { opacity }]} {...rest}>
      {text}
    </AnimatedText>
  );
}
