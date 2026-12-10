import { PressableStateCallbackType, StyleProp, ViewStyle } from 'react-native';
import { softTint } from '@/components/softTint';
import { theme } from '@/constants/theme';
import { FIRST_FILL } from '@/lib/color';

/**
 * How a plain Pressable answers a finger: it dims while held. Cards, tiles and big buttons shrink instead
 * (usePressScale); rows, chips, links and small icon buttons use this so nothing tappable looks inert.
 */
const PRESSED: ViewStyle = { opacity: theme.opacity.pressed };

/** A Pressable `style` that adds the pressed dim to `style`. */
export function withPressed(style?: StyleProp<ViewStyle>) {
  return ({ pressed }: PressableStateCallbackType): StyleProp<ViewStyle> => [style, pressed && PRESSED];
}

/** Home's variant: a held row, tile or chip takes a light tint of the theme colour instead of fading out. */
export function withPressedTint(accent: string, style?: StyleProp<ViewStyle>) {
  return ({ pressed }: PressableStateCallbackType): StyleProp<ViewStyle> => [
    // Under the caller's own background: a rounded view must have one before the tint arrives (see FIRST_FILL).
    { backgroundColor: FIRST_FILL },
    style,
    pressed && { backgroundColor: softTint(accent, 0.2) },
  ];
}

function channels(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * For a raised tile (one with an elevation shadow): the same light tint, but mixed into the tile's own surface so
 * the held fill is solid. A see-through fill lets Android's square elevation shadow show through as a dark box.
 */
export function withPressedSurface(accent: string, surface: string, style?: StyleProp<ViewStyle>) {
  const a = channels(accent);
  const b = channels(surface);
  if (!a || !b) return withPressedTint(accent, style);
  const mix = (i: number) => Math.round(b[i] * 0.8 + a[i] * 0.2);
  const solid = `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`;
  return ({ pressed }: PressableStateCallbackType): StyleProp<ViewStyle> => [
    style,
    pressed && { backgroundColor: solid },
  ];
}
