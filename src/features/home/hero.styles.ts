import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { SCREEN, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter },
    // The top of Home as tiles on its sky: what is left on the large one, the month's figures stacked beside it.
    split: {
      marginHorizontal: SCREEN.gutter,
      flexDirection: 'row',
      alignItems: 'stretch',
      columnGap: 8,
    },
    // At large text the headline keeps the full width, with the figures under it.
    splitStacked: { flexDirection: 'column', rowGap: 8 },
    // As wide as the longest amount asks for, up to a share of the row.
    side: { flexShrink: 1, minWidth: 104, maxWidth: '42%' },
    // The logo's dot, beside the figure's name.
    labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
    labelDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.coral },
    besideRow: { justifyContent: 'flex-start' },
    balanceLabel: { ...FIGURE_LABEL },
    // The line under the figure, its amount a day in the figure's ink.
    figureLine: { ...FIGURE_SUB, marginTop: 2 },
    figureLineStrong: { fontFamily: theme.font.bodyBold, color: summaryInk.text },
    // The one link under the figure: it opens the sum in a sheet.
    sumLink: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 32,
      marginTop: 2,
    },
    sumLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: summaryInk.link },
    // Beside the month's figures, the headline's column reads from the left.
    besideText: { textAlign: 'left' },
    besideLink: { alignSelf: 'flex-start' },
    sumTile: { ...tile(), paddingVertical: 0, overflow: 'hidden' },
    figure: {
      flex: 1,
      minWidth: 0,
      justifyContent: 'center',
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 8,
      borderRadius: theme.radius.xl,
      backgroundColor: `${theme.colors.surface}B8`,
    },
    figureStacked: { flex: 0 },

    headValue: {
      ...FIGURE,
      fontFamily: theme.font.body,
      fontSize: 44,
      lineHeight: 52,
      letterSpacing: -1.5,
      color: summaryInk.text,
    },
    headValueNeg: { color: summaryInk.negative },
    figureValue: { minWidth: 0, minHeight: 44, justifyContent: 'center' },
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
