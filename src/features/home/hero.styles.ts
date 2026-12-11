import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from './homeInk';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    // The month sits on the page itself, with no card behind it.
    card: { marginHorizontal: 16, paddingBottom: 0 },
    dialFigure: { alignItems: 'stretch', gap: 4 },
    dialTop: { alignItems: 'center', justifyContent: 'center' },
    dialTopStacked: { flexDirection: 'column', alignItems: 'stretch' },
    balanceValue: { flexGrow: 1, alignItems: 'stretch', gap: 2 },
    dialBalance: { flexGrow: 0 },
    dialLabel: { fontFamily: theme.font.bodyMedium, fontSize: 11.5, textAlign: 'center' },
    dialAmount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 30,
      lineHeight: 33,
      letterSpacing: -0.8,
      textAlign: 'center',
    },
    dialCaption: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      textAlign: 'center',
      color: summaryInk.secondary,
    },
    step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    stepOff: { opacity: theme.opacity.disabled },
    balanceLabel: { fontFamily: theme.font.bodyMedium, fontSize: 14, color: summaryInk.secondary },
    linkRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 4,
    },
    linkChip: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 4,
    },
    linkChipText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: summaryInk.link },
    footer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 12,
      minHeight: 44,
      alignContent: 'center',
    },
    hidden: {
      display: 'none',
    },
    weekTitle: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      marginBottom: 8,
    },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: 44,
      marginBottom: 0,
    },
    // The card ends on this now that the links row under the legend is gone.
    body: { gap: 2, paddingBottom: 12 },
    figure: {
      minWidth: 0,
      gap: 8,
      paddingTop: 0,
      paddingBottom: 16,
      marginBottom: 12,
    },

    headValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 36,
      fontVariant: ['tabular-nums'],
      lineHeight: 42,
      letterSpacing: -0.8,
      color: summaryInk.text,
    },
    headValueNeg: { color: summaryInk.negative },
    figureCaption: { fontFamily: theme.font.body, fontSize: 12, color: summaryInk.secondary },
    headCaption: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.home.secondaryText,
    },

    figureTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    figureTopStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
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

    workingLast: { marginBottom: 2 },
    working: {
      marginTop: 6,
      marginBottom: 12,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.control,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    workingRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 8,
      paddingVertical: 5,
    },
    workingTotal: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
      marginTop: 3,
      paddingTop: 8,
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
