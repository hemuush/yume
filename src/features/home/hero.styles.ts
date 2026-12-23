import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from './homeInk';
import { theme } from '@/constants/theme';
import { themedValue } from '@/theme/themedStyles';

/** The month's own measures, which the ring's place on the page is worked out from. */
export const MONTH = {
  side: 16,
  /** The row with the month's name. */
  bar: 44,
  /** The ring's marks stand inside its square, so the square reaches past the margin and up under the name. */
  bleed: 10,
  lift: 7,
  /** Between the ring and the figures beside it. */
  gap: 18,
} as const;
const RING = 236;
const NARROW_RING = 208;

/** The ring's side and the width of the figures beside it, on a page `contentWidth` dp wide. */
export function monthLayout(contentWidth: number) {
  const inner = contentWidth - 2 * MONTH.side;
  const ring = inner >= 348 ? RING : NARROW_RING;
  return { inner, ring, figures: inner + MONTH.bleed - ring - MONTH.gap };
}

// Drawn at the design's own measures, not through the app's density scale.
export const styles = themedValue(() =>
  StyleSheet.create({
    month: { marginHorizontal: MONTH.side },
    rest: { marginTop: 5, gap: 12 },
    allowance: {
      marginHorizontal: MONTH.side,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 22,
      backgroundColor: theme.colors.home.surface,
    },
    dialTop: { alignItems: 'center', justifyContent: 'center', gap: 8 },
    dialInline: {
      flexDirection: 'row',
      justifyContent: 'flex-start',
      gap: MONTH.gap,
      marginLeft: -MONTH.bleed,
      marginVertical: -MONTH.lift,
    },
    dialBalance: { alignItems: 'center' },
    dialPerDay: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'center',
      color: summaryInk.secondary,
      fontVariant: ['tabular-nums'],
    },
    step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    stepOff: { opacity: theme.opacity.disabled },
    balanceLabel: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'center',
      color: summaryInk.secondary,
    },
    links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24, marginTop: 2 },
    link: { minHeight: 44, justifyContent: 'center' },
    linkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: summaryInk.link },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 12,
      minHeight: 44,
      alignContent: 'center',
    },
    hidden: { display: 'none' },
    weekTitle: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      marginBottom: 4,
    },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: MONTH.bar },
    barName: { flexShrink: 1, minWidth: 0 },
    body: { gap: 4 },
    headValue: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 31,
      lineHeight: 40,
      letterSpacing: -1,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
      color: summaryInk.text,
    },
    headValueNeg: { color: summaryInk.negative },
    headCaption: {
      flexShrink: 1,
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.home.secondaryText,
    },
    figureValue: { flexShrink: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
    howLink: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
    howLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link },
    insightsLink: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
    },
    insightsText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link },
    working: {
      marginBottom: 12,
      borderRadius: 22,
      backgroundColor: theme.colors.home.surface,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    workingRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      columnGap: 8,
      paddingVertical: 4,
    },
    workingTotal: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
      marginTop: 3,
      paddingTop: 7,
    },
    workingLabel: {
      flexGrow: 1,
      flexBasis: 140,
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    workingLabelTotal: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    workingValue: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    workingValueDue: { color: theme.colors.dueInk },
  })
);
