import { StyleSheet } from 'react-native';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export const wishStyles = themedStyles(() =>
  StyleSheet.create({
    body: { gap: 10 },
    chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', paddingVertical: 4 },
    fieldLabel: { ...GROUP_LABEL, marginBottom: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
    // The optional fields glide open under their button, which brings the gap above them.
    optional: { gap: 10, paddingTop: 10 },
    meta: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary },
    // Notes about the money, set apart by a rule on the left instead of a box.
    panel: {
      gap: 5,
      paddingVertical: 4,
      paddingLeft: 12,
      borderLeftWidth: 2,
      borderLeftColor: theme.colors.borderSoft,
    },
    line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    match: {
      paddingVertical: 10,
      paddingRight: 28,
      gap: 2,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.divider,
    },
    // The picked expense: a tick in the room kept for it, so choosing one never moves the rows under it.
    matchTick: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' },
    error: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.expenseText },
  })
);
