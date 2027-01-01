import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { flatSection, homeCard, HOME_CARD, SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter },
    // The box holding the ring, its figures and the month's links.
    summary: { ...homeCard(), overflow: 'hidden', paddingTop: 12 },
    // The box holding today's goal line.
    todayBox: {
      ...homeCard(),
      marginTop: HOME_CARD.gap,
      paddingHorizontal: HOME_CARD.pad,
      paddingBottom: 10,
    },
    // The soft light stays still behind the ring while the month's own figures slide.
    light: { position: 'absolute', top: 0, left: 0, right: 0 },
    dialFigure: { alignItems: 'stretch', gap: 4 },
    dialTop: { alignItems: 'center', justifyContent: 'center' },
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
    linkRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      columnGap: 12,
      paddingHorizontal: HOME_CARD.pad,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    link: { minHeight: 44, minWidth: 44, maxWidth: '100%', justifyContent: 'center' },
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
      paddingHorizontal: HOME_CARD.pad,
    },
    hidden: {
      display: 'none',
    },
    weekTitle: {
      ...FIGURE_LABEL,
      marginTop: 4,
      marginBottom: 4,
      marginHorizontal: HOME_CARD.pad,
    },
    bars: { paddingHorizontal: HOME_CARD.pad },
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
    headCaption: { ...FIGURE_SUB, flexShrink: 1, paddingVertical: 4, paddingHorizontal: HOME_CARD.pad },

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

    // The sum is rows on the page between two fine rules.
    working: {
      ...flatSection(),
      borderBottomWidth: 0,
      marginHorizontal: HOME_CARD.pad,
      paddingVertical: 6,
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
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    workingValueDue: { color: theme.colors.dueInk },
  })
);
