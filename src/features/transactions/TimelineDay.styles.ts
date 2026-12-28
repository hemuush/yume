import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SCREEN, screenStyles as h } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Activity’s days sit straight on the page, with no card: the day named in bold with its total at the right, then its
 * entries, a 36 dp category disc, name and “category · account” beneath, amount alone at the right, and a hairline
 * between rows that starts under the name. What else is here: groups, the drag lift, and the picked day’s tint.
 */

/** The category disc, and the slot it sits in. */
export const MARK = 36;
/** The side padding of a row (and of the day’s heading, so the two line up). */
const INSET = 12;
/** Between the disc and the text. */
const GAP = 12;
/** A row’s least height. */
export const ROW_H = 48;

export const styles = themedStyles(() =>
  StyleSheet.create({
    // A day is one cell of the list: its name, then its rows.
    day: { marginTop: 6 },
    // Inset so that a row's own padding lands its content on the page's 16 dp edges.
    lane: { marginHorizontal: SCREEN.gutter - INSET },
    dayHead: { ...h.dayHead, paddingHorizontal: INSET, alignItems: 'baseline', rowGap: 3 },
    dayHeadStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    // The chart’s picked day: its heading sits on a soft tint, so the list answers the tap.
    headOn: {
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.home.selected,
    },
    dayLabel: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 22,
      letterSpacing: -0.3,
      color: theme.colors.textPrimary,
    },
    dayTotal: {
      maxWidth: '100%',
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 16,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textMuted,
    },
    // Between two lines of the day: from under the name to the row’s end, as on Home.
    separator: {
      marginLeft: INSET + MARK + GAP,
      marginRight: INSET,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.home.edge,
    },
    lead: { width: MARK, alignItems: 'center', justifyContent: 'center' },
    line: {
      ...h.row,
      minHeight: ROW_H,
      paddingVertical: 6,
      paddingHorizontal: INSET,
      gap: GAP,
      // The pressed tint is a rounded tile, never a square corner over the card's curve.
      borderRadius: theme.radius.md,
    },
    // Large text: the amount wraps under the name.
    wrapLine: { flexWrap: 'wrap', rowGap: 6 },
    wideMid: { flexGrow: 1, flexBasis: '70%' },
    mid: h.mid,
    stackMid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    stackChip: {
      minHeight: 20,
      paddingHorizontal: 6,
      borderRadius: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      backgroundColor: theme.colors.home.control,
    },
    stackCount: { fontFamily: theme.font.bodyBold, fontSize: 11, color: theme.colors.textSecondary },
    entryHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    name: h.title,
    stackName: { flexShrink: 1 },
    sub: {
      ...h.sub,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      marginTop: 1,
      color: theme.colors.home.secondaryText,
    },
    // Spending reads in ink with its minus; only money in is green. Never shrunk to fit: an amount that shrinks inside
    // a flex column was once drawn a few dp tall on a phone.
    amount: h.amount,
    income: h.income,
    // An open group's entries: the same row, with a dot in the category's colour where the disc is, so their text
    // lines up with the group's own.
    subLine: {
      ...h.row,
      gap: GAP,
      paddingVertical: 6,
      paddingHorizontal: INSET,
      minHeight: 44,
      borderRadius: theme.radius.md,
    },
    subLead: { width: MARK, alignItems: 'center', justifyContent: 'center' },
    subDot: { width: 6, height: 6, borderRadius: 3 },
  })
);
