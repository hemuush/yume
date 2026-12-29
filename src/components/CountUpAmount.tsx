import { useEffect, useRef, useState } from 'react';
import { Animated, TextProps } from 'react-native';
import { Text } from '@/components/Text';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { formatMoneyDisplay } from '@/lib/money';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';

const AnimatedText = Animated.createAnimatedComponent(Text);

interface Props extends TextProps {
  /** Amount in minor units, same as formatMoney. */
  minor: number;
  currency?: string;
}

/**
 * A money figure. It shows the real amount at once; a new one fades in briefly so the change is noticed. Figures do
 * not roll or count up, which kept JavaScript busy re-measuring auto-fit text on every frame.
 * Kept as its own component so every figure formats the same way.
 */
export function CountUpAmount({ minor, currency, style, ...rest }: Props) {
  const text = formatMoneyDisplay(minor, currency);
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
    <AnimatedText style={[style, { opacity }]} accessibilityLabel={text} {...rest}>
      {text}
    </AnimatedText>
  );
}
