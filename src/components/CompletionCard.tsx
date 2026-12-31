import { useEffect, useState } from 'react';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { Animated, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from './Text';
import { theme } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';

/** A single short fade; the result and actions never wait for decorative motion. */
export function CompletionCard({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children?: React.ReactNode;
}) {
  const reduce = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    opacity.stopAnimation();
    if (reduce) {
      opacity.setValue(1);
      return;
    }
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: DURATIONS.quick,
      easing: EASE_OUT,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduce]);
  return (
    <Animated.View style={[styles.card, { opacity }]}>
      <Feather name="check" size={28} color={theme.colors.incomeText} accessible={false} />
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.detail}>{detail}</Text>
      {children}
    </Animated.View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    card: { alignItems: 'center', paddingVertical: 20, gap: 8 },
    title: {
      fontFamily: theme.font.body,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.6,
      textAlign: 'center',
      color: theme.colors.textPrimary,
    },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 20,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
