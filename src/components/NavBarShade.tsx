import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';

/** Android's three buttons are about 48 tall; the gesture line is about half that and reads fine over a list. */
const BUTTON_BAR = 32;

/**
 * The page colour behind Android's navigation buttons. The app draws edge to edge, so without it a pushed screen's
 * list shows through the buttons as it scrolls. The tabs have their dock's own fade.
 */
export function NavBarShade() {
  const { bottom } = useSafeAreaInsets();
  if (bottom < BUTTON_BAR) return null;
  return (
    <View
      testID="nav-bar-shade"
      pointerEvents="none"
      style={[styles.shade, { height: bottom, backgroundColor: theme.colors.background }]}
    />
  );
}

const styles = StyleSheet.create({ shade: { position: 'absolute', left: 0, right: 0, bottom: 0 } });
