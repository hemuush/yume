import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The logo's dot, small: it marks today in a calendar and the one figure of a few that is being read. On a picked day
 * (`onPicked`) it takes the ink of the number above it: coral does not read on the sky.
 */
export function AccentDot({ style, onPicked = false }: { style?: StyleProp<ViewStyle>; onPicked?: boolean }) {
  return <View style={[styles.dot, onPicked && styles.onPicked, style]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: theme.colors.today },
    onPicked: { backgroundColor: theme.colors.onPicked },
  })
);
