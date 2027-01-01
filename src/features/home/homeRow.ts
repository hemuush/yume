import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { ROW_GAP, ROW_ICON, ROW_TEXT } from '@/components/rowMetrics';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/** The one row Home's Upcoming, accounts and refunds share: badge, name over one quiet line, amount at the right. */
export const homeRow = themedStyles(() =>
  StyleSheet.create({
    /** Holds a badge's place on a row without one. */
    mark: { width: ROW_ICON },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: SCREEN.rowMinHeight,
      paddingVertical: 8,
    },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    amount: {
      flexShrink: 0,
      maxWidth: '52%',
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      textAlign: 'right',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    // Starts where the names start.
    divider: {
      marginLeft: ROW_TEXT,
      height: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    // A link inside a tile, in line with the names above it.
    link: { minHeight: 48, justifyContent: 'center', paddingLeft: ROW_TEXT },
    linkText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.link,
    },
    bad: { color: theme.colors.expenseText },
    warn: { color: theme.colors.warnInk },
    good: { color: theme.colors.incomeText },
  })
);
