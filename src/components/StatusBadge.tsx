import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** A non-interactive status in plain words; words carry the meaning as well as colour. */
export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'due' | 'warning' | 'complete';
}) {
  const colour =
    tone === 'warning'
      ? theme.colors.expenseText
      : tone === 'due'
        ? theme.colors.warnInk
        : tone === 'complete'
          ? theme.colors.incomeText
          : theme.colors.textSecondary;
  return (
    <View style={styles.badge}>
      <Text style={[styles.label, { color: colour }]}>{label}</Text>
    </View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    badge: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
    },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 11, lineHeight: 16 },
  })
);
