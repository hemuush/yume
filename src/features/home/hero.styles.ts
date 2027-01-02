import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { SCREEN, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter },
    // The soft light stays still behind the figure, at the left where it stands, while the month's figures slide.
    light: { position: 'absolute', top: 30, left: -70, width: 380, height: 300 },
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepOff: { opacity: theme.opacity.disabled },
    balanceLabel: { ...FIGURE_LABEL, textAlign: 'left' },
    // The line under the figure, its amount a day in the figure's ink.
    figureLine: { ...FIGURE_SUB, textAlign: 'left', marginTop: 2 },
    figureLineStrong: { fontFamily: theme.font.bodyBold, color: summaryInk.text },
    // The month's bar and the figures under it.
    parts: { marginTop: 22, gap: 12 },
    // What a picked figure means, under the figures.
    focusLine: { alignItems: 'flex-start' },
    // The one link under the ring, and the tile its sum opens in: no height of its own while the sum is closed.
    sumLink: {
      alignSelf: 'flex-start',
      marginLeft: -4,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 4,
    },
    sumLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: summaryInk.link },
    sumTile: { ...tile(), paddingVertical: 0, overflow: 'hidden' },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
      // The arrows' own marks, not their 44 dp targets, line up with the page's edge.
      marginHorizontal: -8,
    },
    body: { gap: 2 },
    figure: { minWidth: 0, paddingTop: 14 },

    headValue: {
      ...FIGURE,
      fontFamily: theme.font.body,
      fontSize: 48,
      lineHeight: 58,
      letterSpacing: -1.6,
      textAlign: 'left',
      color: summaryInk.text,
    },
    headValueNeg: { color: summaryInk.negative },
    headCaption: { ...FIGURE_SUB, textAlign: 'left', flexShrink: 1, paddingVertical: 4 },

    beforeLess: { color: theme.colors.incomeText, paddingTop: 0 },
    beforeMore: { color: theme.colors.expenseText, paddingTop: 0 },

    figureValue: { flexShrink: 1, minWidth: 0, maxWidth: '100%', minHeight: 44, justifyContent: 'center' },
    // The sum's rows, on their own tile under the link that opens them.
    working: {
      paddingTop: 10,
      paddingBottom: 12,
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
