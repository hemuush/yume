import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { SCREEN, tile } from '@/components/screenStyles';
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
    // The month's figures on a tile under the ring, where there is no room for them beside it.
    panel: { ...tile(), marginTop: 10, paddingVertical: 0, overflow: 'hidden' },
    panelFigures: { paddingTop: 12, paddingBottom: 6 },
    // What a picked figure means, centred under the ring.
    focusLine: { alignItems: 'center', paddingHorizontal: 8 },
    // The one link under the ring, and the tile its sum opens in: no height of its own while the sum is closed.
    sumLink: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 14,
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
