import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/** Home's rows: a bare line icon this wide, then the name. */
export const HOME_MARK = 24;
const MARK_GAP = 12;
/** The side padding inside a tile, so its icon and words stand clear of the rounded corner. */
const TILE_PAD = 14;

/** The one row Home's Upcoming, accounts and refunds share: icon, name over one quiet line, amount at the right. */
export const homeRow = themedStyles(() =>
  StyleSheet.create({
    // What the rows stand on: a plain rounded tile a step lighter than the page, with no outline.
    tile: {
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.surface,
      paddingHorizontal: TILE_PAD,
    },
    mark: { width: HOME_MARK, alignItems: 'center', justifyContent: 'center' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: MARK_GAP,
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
      marginLeft: HOME_MARK + MARK_GAP,
      height: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    // A link inside a tile, in line with the names above it.
    link: { minHeight: 48, justifyContent: 'center', paddingLeft: HOME_MARK + MARK_GAP },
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
