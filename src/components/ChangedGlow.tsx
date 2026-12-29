import { useEffect, useEffectEvent } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { useGoldGlow } from '@/hooks/useGoldGlow';
import { onSettingsRestored } from '@/lib/dataEvents';
import { takeJustAdded } from '@/lib/justAdded';
import { themedStyles } from '@/theme/themedStyles';

/** A card made this recently counts as just saved the first time it is drawn. */
const NEW_MS = 60_000;
const MAX_REMEMBERED = 512;
const seen = new Map<string, string>();
// Restore can reuse an id for different data.
onSettingsRestored(() => seen.clear());

/** SQLite's `datetime('now')` is UTC without saying so. */
function madeJustNow(createdAt: string | undefined): boolean {
  if (!createdAt) return false;
  const iso = createdAt.includes('T') ? createdAt : `${createdAt.replace(' ', 'T')}Z`;
  return Date.now() - Date.parse(iso) < NEW_MS;
}

/**
 * The soft gold wash of Home and Activity on a card whose figures just changed, or that was just made. It needs no
 * call where the save happens: the card remembers what it last showed. Make it the card's first child.
 */
export function ChangedGlow({
  id,
  signature,
  createdAt,
  radius = 0,
}: {
  /** Which card, e.g. `goal:<id>`. */
  id: string;
  /** What it shows; a change in this is what lights it. */
  signature: string;
  /** When the thing was made, where it keeps that. */
  createdAt?: string;
  radius?: number;
}) {
  const [glow, start] = useGoldGlow();
  const check = useEffectEvent(() => {
    const before = seen.get(id);
    seen.delete(id);
    seen.set(id, signature);
    if (seen.size > MAX_REMEMBERED) seen.delete(seen.keys().next().value!);
    if (before === signature) return;
    if (before !== undefined || madeJustNow(createdAt) || takeJustAdded([id], 'card')) start();
  });
  useEffect(() => {
    check();
  }, [id, signature]);

  if (!glow) return null;
  return (
    <Animated.View
      testID="changed-glow"
      pointerEvents="none"
      style={[styles.glow, { borderRadius: radius, opacity: glow }]}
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
  })
);
