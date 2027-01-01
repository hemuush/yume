import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { EYEBROW, SECTION_GAP } from '@/constants/textStyles';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The app's one visual system: every card, section heading and list row is built from these so no block gets
 * its own padding, icon size or type scale (it had drifted: 30/36/38px icons, 11.5-13.5pt row text).
 */
export const SCREEN = {
  /** Space above each section heading (and between a hero card and the block under it). */
  sectionGap: SECTION_GAP.top,
  gutter: 24,
  /** The side padding a row has inside its section: none, rows start on the gutter like their heading. */
  rowInset: 0,
  rowMinHeight: 52,
  /** The room a date takes at the start of its row. */
  mark: 40,
} as const;

/**
 * A group set off on the page: no fill, no rounded box, just a 1 dp rule above and below. Spread it into a style
 * (inside a `themedStyles` factory) and give the content the screen gutter by its padding and margin.
 */
export const flatSection = () =>
  ({
    backgroundColor: 'transparent',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.colors.borderSoft,
  }) as const;

/** Home's boxed blocks: how far a box stands from the screen's edges, its own side padding and the gap between two. */
export const HOME_CARD = { gutter: 16, pad: 16, gap: 12 } as const;

/** One of Home's boxes: a surface with a hairline round it. Spread it into a style, like `flatSection`. */
export const homeCard = () =>
  ({
    marginHorizontal: HOME_CARD.gutter,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.borderSoft,
    borderRadius: theme.radius.lg,
  }) as const;

export const screenStyles = themedStyles(() =>
  StyleSheet.create({
    // No card boxes: a section is its rows on the page, on the same gutter as its heading.
    card: { marginHorizontal: SCREEN.gutter - SCREEN.rowInset },
    // A section inside a sheet, which already has its own side padding.
    cardInSheet: { marginHorizontal: 0, marginBottom: 12 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: theme.space.row,
      paddingHorizontal: SCREEN.rowInset,
      minHeight: SCREEN.rowMinHeight,
    },
    divider: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    // The rule between two rows of one list: it starts where the words do, past the 30 icon and the gap (8, drawn as 7:
    // `themedStyles` tightens it). Drawn as the
    // row's own child; `divider` is the full-width rule.
    rowRule: {
      position: 'absolute',
      top: 0,
      left: 37,
      right: 0,
      height: 1,
      backgroundColor: theme.colors.borderSoft,
    },
    mid: { flex: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textMuted,
      marginTop: 2,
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
