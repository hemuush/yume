import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { EYEBROW, SECTION_GAP } from '@/constants/textStyles';
import { themedStyles } from '@/theme/themedStyles';
import { ROW_GAP, ROW_TEXT } from './rowMetrics';

/**
 * The app's one visual system: every card, section heading and list row is built from these so no block gets
 * its own padding, icon size or type scale (it had drifted: 30/36/38px icons, 11.5-13.5pt row text).
 */
export const SCREEN = {
  /** Space above each section heading (and between a hero card and the block under it). */
  sectionGap: SECTION_GAP.top,
  gutter: 24,
  /** The side padding a row has inside its section: none, the tile it stands on has its own (`tilePad`). */
  rowInset: 0,
  /** The side padding inside a tile, so an icon and its words stand clear of the rounded corner. */
  tilePad: 14,
  rowMinHeight: 52,
  /** The room a date takes at the start of its row. */
  mark: 40,
} as const;

/**
 * What a list or a group stands on: a white tile with round corners, a step lighter than the page, with no outline.
 * Spread it into a style (inside a `themedStyles` factory) and give it the screen gutter as its side margin.
 */
export const tile = () =>
  ({
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: SCREEN.tilePad,
    // So the first and the last row's pressed tint stays clear of the corners.
    paddingVertical: 4,
  }) as const;

export const screenStyles = themedStyles(() =>
  StyleSheet.create({
    card: { ...tile(), marginHorizontal: SCREEN.gutter },
    // A tile inside a sheet, which already has its own side padding.
    cardInSheet: { marginHorizontal: 0, marginBottom: 12 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      paddingVertical: theme.space.row,
      paddingHorizontal: SCREEN.rowInset,
      minHeight: SCREEN.rowMinHeight,
    },
    divider: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    // The rule between two rows of one list: it starts where the words do. Drawn as the row's own child; `divider` is the
    // full-width rule.
    rowRule: {
      position: 'absolute',
      top: 0,
      left: ROW_TEXT,
      right: 0,
      height: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    // A small action inside a row or on a tile ("Set ₹3,000", "Continue"): a pale sky pill. It is 36 tall; its button adds
    // the rest of the 48 as `hitSlop`.
    pill: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.primaryTint,
    },
    pillText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    mid: { flex: 1, minWidth: 0 },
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
    },
    subUrgent: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    amount: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    income: { color: theme.colors.incomeText },
    expense: { color: theme.colors.expenseText },
    // A day named inside a list card, above its rows ("TODAY", with what the day spent at the right): Home's Recent
    // activity and Activity's days. After the first, a hairline above it divides it from the day before.
    dayHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: 8,
      paddingHorizontal: SCREEN.rowInset,
      paddingTop: 10,
      paddingBottom: 2,
    },
    dayHeadText: { ...EYEBROW, fontFamily: theme.font.bodyBold, fontSize: 11, fontVariant: ['tabular-nums'] },
  })
);
