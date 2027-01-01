import { StyleSheet } from 'react-native';
import { ROW_TEXT } from '@/components/rowMetrics';
import { tile } from '@/components/screenStyles';
import { GROUP_LABEL } from '@/features/shared/groupLabel';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export const wishStyles = themedStyles(() =>
  StyleSheet.create({
    chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: theme.space.group },
    fieldLabel: GROUP_LABEL,
    // A line on the sheet itself, between two fields or under the figure.
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      marginBottom: theme.space.group,
      color: theme.colors.textSecondary,
    },
    problem: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      marginBottom: theme.space.group,
      color: theme.colors.expenseText,
    },
    // Notes about the money, on a tile of their own.
    panel: { ...tile(), gap: 6, paddingVertical: 12, marginBottom: 12 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
    meta: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    error: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.expenseText },
    // The wish's own note, in its own tile as a goal's letter is.
    note: { paddingVertical: 14, rowGap: 4 },
    noteText: { fontFamily: theme.font.body, fontSize: 15, lineHeight: 21, color: theme.colors.textPrimary },
    // The earlier prices, in the column of the words above them.
    prices: { marginLeft: ROW_TEXT, paddingBottom: 12, gap: 6 },
    line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    price: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    // The picked expense: a tick in the room kept for it, so choosing one never moves the words beside it.
    tick: { width: 18, alignItems: 'flex-end' },
  })
);
