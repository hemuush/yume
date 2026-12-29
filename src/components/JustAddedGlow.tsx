import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { useGoldGlow } from '@/hooks/useGoldGlow';
import { JustAddedSurface, justAddedVersion, subscribeJustAdded, takeJustAdded } from '@/lib/justAdded';
import { themedStyles } from '@/theme/themedStyles';
import { softTint } from '@/components/softTint';

/**
 * A soft gold wash behind a row just saved on Add, fading after a moment (lib/justAdded). Make it the row's
 * first child: it fills the row behind the content. Reduce motion: shows then goes, no fade.
 */
export function JustAddedGlow({ ids, surface }: { ids: string[]; surface: JustAddedSurface }) {
  const [glow, start] = useGoldGlow();
  const version = useSyncExternalStore(subscribeJustAdded, justAddedVersion);
  const idsKey = ids.join('|');
  // `ids` is compared through `idsKey`, so the effect starts the glow through an Effect Event instead of
  // depending on it.
  const startGlow = useEffectEvent(() => {
    if (takeJustAdded(ids, surface)) start();
  });
  useEffect(() => {
    startGlow();
  }, [idsKey, surface, version]);

  if (!glow) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.glow, surface === 'homeBalance' && styles.balance, { opacity: glow }]}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    glow: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.colors.idGold,
    },
    balance: { backgroundColor: softTint(theme.colors.primary, 0.16), borderRadius: theme.radius.md },
  })
);
