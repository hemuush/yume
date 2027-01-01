import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter },
    // The soft light stays still behind the ring while the month's own figures slide.
    light: { position: 'absolute', top: 38, left: 0, right: 0 },
    dialFigure: { alignItems: 'stretch', gap: 4 },
    dialTop: { alignItems: 'center', justifyContent: 'center' },
    dialBeside: { flexDirection: 'row', justifyContent: 'space-between' },
    // The light stays behind the ring, which sits to the right of the figures' column.
    lightBeside: { left: 112 },
    dialTopStacked: { flexDirection: 'column', alignItems: 'stretch' },
    balanceValue: { flexGrow: 1, alignItems: 'stretch' },
    dialBalance: { flexGrow: 0 },
    dialCaption: FIGURE_SUB,
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepOff: { opacity: theme.opacity.disabled },
    balanceLabel: FIGURE_LABEL,
    // One soft bar: the month's links share its width, with room between them instead of rules.
    linkRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
      paddingHorizontal: 6,
      marginTop: 10,
    },
    link: {
      flexGrow: 1,
      minHeight: 44,
      minWidth: 44,
      maxWidth: '100%',
      paddingHorizontal: 3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    linkText: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 18, color: summaryInk.link },
    linkTextOn: { fontFamily: theme.font.bodyBold, color: summaryInk.text },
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
      ...FIGURE_LABEL,
      marginTop: 4,
      marginBottom: 4,
    },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
      // The arrows' own marks, not their 44 dp targets, line up with the page's edge.
      marginHorizontal: -8,
    },
    body: { gap: 2 },
    figure: {
      minWidth: 0,
      gap: 8,
      paddingBottom: 4,
    },

    headValue: { ...FIGURE, color: summaryInk.text },
    headValueNeg: { color: summaryInk.negative },
    figureCaption: FIGURE_SUB,
    headCaption: { ...FIGURE_SUB, flexShrink: 1, paddingVertical: 4 },

    beforeLess: { color: theme.colors.incomeText, paddingTop: 0 },
    beforeMore: { color: theme.colors.expenseText, paddingTop: 0 },

    figureTop: { alignItems: 'center', paddingVertical: 20 },
    figureTopStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
    figureValue: { flexShrink: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
    howLink: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
    howLinkText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.link },

    insightsLink: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
    },
    insightsText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.link },

    // The sum is rows on a tile of its own, as the sections under the card are.
    working: {
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.surface,
      marginTop: 10,
      paddingVertical: 10,
      paddingHorizontal: 16,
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
      borderTopWidth: 1,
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
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    workingValueTotal: { fontFamily: theme.font.bodyBold },
    workingValueDue: { color: theme.colors.dueInk },
  })
);
