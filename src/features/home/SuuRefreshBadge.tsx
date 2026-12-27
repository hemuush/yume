import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SuuIllustration } from '@/components/SuuIllustration';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';

/** How long the mark shows, its fades in and out included. */
const SHOWN_MS = 900;

/**
 * The Yume mark, shown for a moment once a pull-to-refresh has finished: it fades in, rests, and fades out.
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
      duration: SHOWN_MS,
      easing: Easing.linear,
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
    inputRange: [0, 0.2, 1],
    outputRange: [0.92, 1, 1],
  });
  const opacity = progress.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] });

  return (
    <Animated.View
      pointerEvents="none"
      // Below the status bar: at the very top it sat among the clock and battery.
      style={[styles.badge, { top: insets.top + 4, opacity, transform: [{ scale }] }]}
    >
      <SuuIllustration size={40} animate={false} />
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    badge: { position: 'absolute', alignSelf: 'center', zIndex: 20 },
  })
);
