import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export const wishStyles = themedStyles(() =>
  StyleSheet.create({
    body: { gap: 10 },
    chips: { flexDirection: 'row', gap: 14, flexWrap: 'wrap', paddingVertical: 6 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary, flexShrink: 1 },
    meta: { fontFamily: theme.font.body, fontSize: 14, lineHeight: 20, color: theme.colors.textSecondary },
    price: { fontFamily: theme.font.bodyBold, fontSize: 27, color: theme.colors.textPrimary },
    panel: {
      padding: 14,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.selected,
      gap: 5,
    },
    line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    match: { padding: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.surfaceAlt, gap: 4 },
    error: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.expense },
  })
);
