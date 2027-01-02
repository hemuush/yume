import { StyleSheet } from 'react-native';
import { homeInk as summaryInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { SCREEN, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter },
    // The top of Home in two columns: the month's figures at the left, what is left centred at the right.
    split: {
      marginHorizontal: SCREEN.gutter,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 12,
    },
    // At large text the headline comes first, with the figures under it at full width.
    splitStacked: { flexDirection: 'column-reverse', alignItems: 'stretch', rowGap: 12 },
    // The month's figures stand on a rounded panel that lets the sky through.
    panel: {
      borderRadius: 32,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: `${theme.colors.surface}A8`,
    },
    side: { width: 120 },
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
      minHeight: 36,
      marginTop: 8,
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      backgroundColor: `${theme.colors.surface}BF`,
    },
    sumLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: summaryInk.link },
    sumTile: { ...tile(), paddingVertical: 0, overflow: 'hidden' },
    figure: { flex: 1, minWidth: 0 },
    figureStacked: { flex: 0 },

    headValue: {
      ...FIGURE,
      fontFamily: theme.font.body,
      fontSize: 48,
      lineHeight: 58,
      letterSpacing: -1.6,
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
