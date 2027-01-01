import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { ROW_TEXT } from '@/components/rowMetrics';

/** The rule between two icon rows of a Plans list: it starts where the words do. Drawn as a child of the lower row. */
export function RowRule({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.rule, style]} pointerEvents="none" />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rule: {
      position: 'absolute',
      top: 0,
      left: ROW_TEXT,
      right: 0,
      height: 1,
      backgroundColor: theme.colors.borderSoft,
    },
  })
);
