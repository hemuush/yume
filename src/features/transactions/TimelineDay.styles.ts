import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { SCREEN, screenStyles as h } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Activity's days: the day named in small spaced capitals with what it spent beside it, then one bare row per entry (a
 * thin category icon in its own slot, name and "category · account" beneath, amount alone at the right) with a fine rule
 * between rows that starts under the name. No card, fill or shadow; only a held line is lifted off the page.
 */

/** The category icon's slot. */
export const MARK = 20;
/** The icon itself. */
export const GLYPH = 19;
/** Between the icon and the text. */
const GAP = 16;
/** How far a row's pressed tint reaches past the text into the margin. */
const BLEED = 8;
/** A row's least height. */
export const ROW_H = 52;

export const styles = themedStyles(() =>
  StyleSheet.create({
    day: { marginTop: 12 },
    // Nothing is clipped, so a held line's shadow is whole.
    lane: { marginHorizontal: SCREEN.gutter, overflow: 'visible' },
    dayHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      columnGap: 10,
      rowGap: 3,
      paddingTop: 12,
      paddingBottom: 6,
      justifyContent: 'space-between',
      marginHorizontal: -BLEED,
      paddingHorizontal: BLEED,
    },
    dayHeadStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    // The chart’s picked day or week: a short accent rule under its heading, taking no room, so the list answers the tap.
    headRule: { position: 'absolute', left: BLEED, bottom: 0 },
    dayLabel: { ...SECTION_TITLE, flexShrink: 1, fontVariant: ['tabular-nums'] },
    dayTotal: {
      maxWidth: '100%',
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 18,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    // Between two lines of the day: from under the name to the row’s end.
    separator: {
      marginLeft: MARK + GAP,
      height: 1,
      backgroundColor: theme.colors.divider,
    },
    lead: { width: MARK, alignItems: 'center', justifyContent: 'center' },
    // While selecting, in the icon's slot; its height keeps the line as tall as with the icon.
    tick: {
      width: MARK,
      height: MARK,
      borderRadius: MARK / 2,
      borderWidth: 1,
      borderColor: theme.colors.textSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tickOn: { borderColor: theme.colors.ink, backgroundColor: theme.colors.ink },
    line: {
      ...h.row,
      minHeight: ROW_H,
      paddingVertical: theme.space.row,
      marginHorizontal: -BLEED,
      paddingHorizontal: BLEED,
      // Not `gap`, which themedStyles tightens: the text starts exactly where the separator does.
      gap: undefined,
      columnGap: GAP,
      // The pressed tint is a rounded tile that reaches a little past the text.
      borderRadius: theme.radius.md,
    },
    // Large text: the amount wraps under the name.
    wrapLine: { flexWrap: 'wrap', rowGap: 6 },
    wideMid: { flexGrow: 1, flexBasis: '70%' },
    mid: h.mid,
    stackMid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    stackChip: {
      minHeight: 20,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    stackCount: { fontFamily: theme.font.bodyBold, fontSize: 11, color: theme.colors.textSecondary },
    entryHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    name: h.title,
    stackName: { flexShrink: 1 },
    sub: {
      ...h.sub,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 15,
      marginTop: 1,
      color: theme.colors.textSecondary,
    },
    // Spending reads in ink with its minus; only money in is green. Never shrunk to fit: an amount that shrinks inside
    // a flex column was once drawn a few dp tall on a phone.
    amount: h.amount,
    income: h.income,
    // An open group's entries: the same row, with a dot in the category's colour where the icon is, so their text
    // lines up with the group's own.
    subLine: {
      ...h.row,
      gap: undefined,
      columnGap: GAP,
      paddingVertical: 6,
      marginHorizontal: -BLEED,
      paddingHorizontal: BLEED,
      minHeight: 44,
      borderRadius: theme.radius.md,
    },
    subLead: { width: MARK, alignItems: 'center', justifyContent: 'center' },
    subDot: { width: 6, height: 6, borderRadius: 3 },
  })
);
