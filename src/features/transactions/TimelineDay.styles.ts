import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { ROW_GAP, ROW_ICON, ROW_TEXT } from '@/components/rowMetrics';
import { SCREEN, screenStyles as h, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Activity's days: the day named on the page with what it spent beside it, then a white tile with one row per entry (the
 * category's badge, name and "category · account" beneath, amount alone at the right) and a fine rule between rows that
 * starts under the name. Only a held line is lifted off the tile.
 */

/** How far a row's pressed tint reaches past the text into the tile's own padding. */
const BLEED = 8;
/** A row's least height. */
export const ROW_H = 52;

export const styles = themedStyles(() =>
  StyleSheet.create({
    day: { marginTop: 12 },
    // Nothing is clipped, so a held line's shadow is whole.
    lane: { marginHorizontal: SCREEN.gutter, overflow: 'visible' },
    rows: tile(),
    dayHead: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      columnGap: 10,
      rowGap: 3,
      paddingTop: 12,
      paddingBottom: 9,
    },
    dayHeadStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    // The chart’s picked day or week: a short accent rule under its heading, taking no room, so the list answers the tap.
    // In the page's margin, level with the day's name.
    headDot: { position: 'absolute', left: -11, bottom: 15 },
    dayLabel: { ...SECTION_TITLE, flexShrink: 1, fontVariant: ['tabular-nums'] },
    dayTotal: {
      maxWidth: '100%',
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    // Between two lines of the day: from under the name to the row’s end.
    separator: {
      marginLeft: ROW_TEXT,
      height: 1,
      backgroundColor: theme.colors.divider,
    },
    // As tall as the badge, so a line keeps its height while a tick stands in for it.
    lead: { width: ROW_ICON, height: ROW_ICON, alignItems: 'center', justifyContent: 'center' },
    // While selecting, in the badge's place.
    tick: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.5,
      borderColor: theme.colors.controlOff,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tickOn: { borderColor: theme.colors.picked, backgroundColor: theme.colors.picked },
    line: {
      ...h.row,
      minHeight: ROW_H,
      paddingVertical: theme.space.row,
      marginHorizontal: -BLEED,
      paddingHorizontal: BLEED,
      // Not `gap`, which themedStyles tightens: the text starts exactly where the separator does.
      gap: undefined,
      columnGap: ROW_GAP,
      // The pressed tint is a rounded tile that reaches a little past the text.
      borderRadius: theme.radius.md,
    },
    // Large text: the amount wraps under the name.
    wrapLine: { flexWrap: 'wrap', rowGap: 6 },
    wideMid: { flexGrow: 1, flexBasis: '70%' },
    amountUnder: { marginLeft: ROW_TEXT },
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
      columnGap: ROW_GAP,
      paddingVertical: 6,
      marginHorizontal: -BLEED,
      paddingHorizontal: BLEED,
      minHeight: 44,
      borderRadius: theme.radius.md,
    },
    subLead: { width: ROW_ICON, alignItems: 'center', justifyContent: 'center' },
    subDot: { width: 6, height: 6, borderRadius: 3 },
  })
);
