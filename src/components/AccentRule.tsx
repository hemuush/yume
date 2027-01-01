import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The short coral rule under today in a calendar, and under the one figure of a few that is chosen. On a picked day
 * (`onPicked`) it takes the ink of the number above it: coral does not read on the sky.
 */
export function AccentRule({
  style,
  onPicked = false,
}: {
  style?: StyleProp<ViewStyle>;
  onPicked?: boolean;
}) {
  return <View style={[styles.rule, onPicked && styles.onPicked, style]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rule: { width: 16, height: 2, borderRadius: 1, backgroundColor: theme.colors.today },
    onPicked: { backgroundColor: theme.colors.onPicked },
  })
);
