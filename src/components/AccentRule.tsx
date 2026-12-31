import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The short coral rule under (or over) the chosen tab, and under today in a calendar. On a disc or chip filled with ink
 * (`onInk`) it takes the page colour, like the number above it: coral does not read on the dark mode's pale ink.
 */
export function AccentRule({ style, onInk = false }: { style?: StyleProp<ViewStyle>; onInk?: boolean }) {
  return <View style={[styles.rule, onInk && styles.onInk, style]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rule: { width: 16, height: 2, borderRadius: 1, backgroundColor: theme.colors.today },
    onInk: { backgroundColor: theme.colors.background },
  })
);
