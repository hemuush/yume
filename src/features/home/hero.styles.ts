import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from './homeInk';
import { theme } from '@/constants/theme';
import { themedValue } from '@/theme/themedStyles';

/** The month panel's own measures, which the ring's place in it is worked out from. */
export const PANEL = {
  side: 16,
  pad: 14,
  top: 4,
  bar: 44,
  barGap: 4,
  /** Between the ring and the figures beside it. */
  gap: 10,
} as const;

/** The ring's side and the width of the figures beside it, for a panel `width` dp wide on the page. */
export function panelLayout(contentWidth: number) {
  const inner = contentWidth - 2 * PANEL.side - 2 * PANEL.pad;
  const figures = Math.min(150, Math.max(128, Math.floor(inner * 0.42)));
  const ring = Math.min(192, inner - figures - PANEL.gap);
  return { inner, ring, figures: Math.min(220, inner - ring - PANEL.gap) };
}

// Drawn at the design's own measures, not through the app's density scale.
export const styles = themedValue(() =>
  StyleSheet.create({
    panel: {
      marginHorizontal: PANEL.side,
      paddingHorizontal: PANEL.pad,
      paddingTop: PANEL.top,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
    },
    // What follows the month slides over it as Home scrolls, so it carries the page's own colour.
    rest: {
      paddingTop: 8,
      gap: 8,
    },
    restFace: {
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      backgroundColor: theme.colors.home.background,
    },
    restGroup: { gap: 8 },
    restEdge: { position: 'absolute', left: 0, right: 0, top: -14, height: 40 },
    card: { marginHorizontal: PANEL.side },
    allowance: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    dialTop: { alignItems: 'center', justifyContent: 'center', gap: 8 },
    dialInline: { flexDirection: 'row', justifyContent: 'space-between', gap: PANEL.gap },
    dialBalance: { alignItems: 'center' },
    dialLabel: { fontFamily: theme.font.bodyMedium, fontSize: 12, lineHeight: 16 },
    dialCaption: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      textAlign: 'center',
      color: summaryInk.secondary,
    },
    dialPerDay: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 15,
      textAlign: 'center',
      color: summaryInk.text,
      fontVariant: ['tabular-nums'],
    },
    step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    stepDisc: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepOff: { opacity: theme.opacity.disabled },
    balanceLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 17,
      textAlign: 'center',
      color: summaryInk.secondary,
    },
    breakdown: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 38,
      gap: 4,
      paddingHorizontal: 12,
    },
    noBreakdown: { height: 14 },
    linkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 14,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    linkRowWrap: { flexWrap: 'wrap' },
    linkChipWrap: { flexBasis: 'auto', paddingHorizontal: 10 },
    linkSlot: { flexGrow: 1, flexDirection: 'row', alignItems: 'center' },
    linkDivider: {
      flexShrink: 0,
      width: StyleSheet.hairlineWidth,
      height: 16,
      backgroundColor: theme.colors.home.edge,
    },
    activeDay: { backgroundColor: theme.colors.primaryTint, borderRadius: 14 },
    linkChip: {
      minHeight: 44,
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 4,
    },
    linkChipText: {
      flexShrink: 1,
      textAlign: 'center',
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: summaryInk.link,
    },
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
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: PANEL.bar,
      marginBottom: PANEL.barGap,
      marginHorizontal: -4,
    },
    barName: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'center' },
    body: { gap: 4 },
    headValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 30,
      lineHeight: 36,
      letterSpacing: -0.8,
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
      marginBottom: PANEL.pad,
      borderRadius: 14,
      backgroundColor: theme.colors.home.surface,
      paddingHorizontal: 12,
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
