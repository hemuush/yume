import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The box of every field (typed in, picked from a calendar or a list, searched with): white and rounded, its edge in blue
 * while it is being typed in and red while what is in it is refused. The edge is always there, so nothing moves.
 */
export const fieldStyles = themedStyles(() =>
  StyleSheet.create({
    box: {
      minHeight: 48,
      paddingHorizontal: 14,
      borderRadius: theme.radius.lg,
      borderWidth: 1.5,
      borderColor: 'transparent',
      backgroundColor: theme.colors.surface,
    },
    focused: { borderColor: theme.colors.action },
    wrong: { borderColor: theme.colors.expenseText },
  })
);
