import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    // The month card sits straight on the page: no box, so the one figure and its line lead Home.
    card: { paddingTop: 4 },
    figure: { paddingHorizontal: SCREEN.gutter + 6, minWidth: 0 },
    headLabel: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.home.secondaryText,
    },
    figureValue: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', maxWidth: '100%' },
    headValue: {
      // The one number Home is about: large and light, so it reads at a glance without shouting.
      fontFamily: theme.font.bodyLight,
      fontSize: 52,
      lineHeight: 58,
      letterSpacing: -2,
      fontVariant: ['tabular-nums'],
      color: theme.colors.ink,
    },
    headValueNeg: { color: theme.colors.expenseText },
    figureCaption: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.home.secondaryText },
    pace: { fontFamily: theme.font.bodyMedium, fontSize: 12.5, marginTop: 6 },
    paceAhead: { color: theme.colors.expenseText },
    paceUnder: { color: theme.colors.link },
    goalLeft: { color: theme.colors.home.secondaryText },
    links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, marginTop: 2 },
    howLink: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 40 },
    howLinkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    link: { minHeight: 44, justifyContent: 'center' },
    linkText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    working: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 4,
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
    workingNote: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      paddingTop: 6,
    },
  })
);
