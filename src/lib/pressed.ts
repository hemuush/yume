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
