import { useEffect, useRef, useState } from 'react';
import { EASE_OUT } from '@/lib/motionTimings';
import { Animated, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SuuIllustration } from '@/components/SuuIllustration';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Suu's "welcome back" pop, played once after pull-to-refresh ends (overshoot in, two wobbles, settle out).
 * RefreshControl's native spinner stays untouched: replacing it reliably needs a custom gesture control.
 */
export function SuuRefreshBadge({ refreshing }: { refreshing: boolean }) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const wasRefreshing = useRef(false);
  const [visible, setVisible] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const completed = wasRefreshing.current && !refreshing;
    wasRefreshing.current = refreshing;
    if (!completed || reduce) {
      setVisible(false);
      return;
    }
    setVisible(true);
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 1100,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished) setVisible(false);
    });
    return () => animation.stop();
  }, [refreshing, reduce, progress]);

  if (!visible || refreshing || reduce) return null;

  const scale = progress.interpolate({
    inputRange: [0, 0.18, 0.85, 1],
    outputRange: [0.4, 1.08, 1, 0.6],
  });
  const opacity = progress.interpolate({ inputRange: [0, 0.12, 0.82, 1], outputRange: [0, 1, 1, 0] });
  const rotate = progress.interpolate({
    inputRange: [0, 0.3, 0.42, 0.54, 0.66, 1],
    outputRange: ['0deg', '-10deg', '10deg', '-8deg', '0deg', '0deg'],
  });

  return (
    <Animated.View
      pointerEvents="none"
      // Below the status bar: at the very top it sat among the clock and battery.
      style={[styles.badge, { top: insets.top + 4, opacity, transform: [{ scale }, { rotate }] }]}
    >
      <SuuIllustration size={40} pose="peek" />
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    badge: { position: 'absolute', alignSelf: 'center', zIndex: 20 },
  })
);
