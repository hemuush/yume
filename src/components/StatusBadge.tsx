import { View, StyleSheet } from 'react-native';
import { Text } from './Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** A non-interactive status as a small tinted pill; its word carries the meaning as well as its colour. */
export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'due' | 'warning' | 'complete';
}) {
  const { fill, word } = {
    neutral: { fill: theme.colors.primaryTint, word: theme.colors.link },
    due: { fill: theme.colors.goldTint, word: theme.colors.warnInk },
    warning: { fill: theme.colors.expenseTint, word: theme.colors.expenseText },
    complete: { fill: theme.colors.incomeTint, word: theme.colors.incomeText },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: fill }]}>
      <Text style={[styles.label, { color: word }]}>{label}</Text>
    </View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    badge: {
      alignSelf: 'flex-start',
      maxWidth: '100%',
      paddingHorizontal: 8,
      borderRadius: theme.radius.pill,
    },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 11, lineHeight: 18 },
  })
);
