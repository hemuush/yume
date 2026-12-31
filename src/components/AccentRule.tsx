import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** The short coral rule under (or over) the chosen tab: the one mark of a selection made by tabs. */
export function AccentRule({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.rule, style]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rule: { width: 16, height: 2, borderRadius: 1, backgroundColor: theme.colors.today },
  })
);
