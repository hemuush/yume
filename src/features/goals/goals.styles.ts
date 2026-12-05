import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SCREEN, flatSection } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';

// Shared by the Savings Goals screen and its GoalCard / AddGoalModal /
// ContributeModal / GoalDetailModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    errorBanner: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      marginBottom: 4,
      padding: 14,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.expenseTint,
      borderWidth: theme.border.thin,
      borderColor: theme.colors.expense,
    },
    errorTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.expenseText },
    errorDetail: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 3,
      lineHeight: 16,
    },

    card: { ...flatSection(), marginHorizontal: 0, marginBottom: 12, padding: 16 },
    // The one card holding every goal row.
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginHorizontal: SCREEN.gutter,
      marginTop: 4,
    },
    // A slim dashed row under the grid, so it never grows into an empty card when the goals fill the last row.
    newTile: {
      flexBasis: '100%',
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      borderRadius: 22,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: homeInk.rest,
    },
    newDisc: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: homeInk.chip,
    },
    newText: { fontFamily: theme.font.bodyMedium, fontSize: 14, color: homeInk.link },
    list: { ...flatSection(), marginHorizontal: 16, overflow: 'hidden' },
    skeletonRow: { padding: 14, gap: 8 },
    skeletonDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider },
    cardArchived: { opacity: 0.6 },

    errorText: {
      fontFamily: theme.font.body,
      color: theme.colors.expenseText,
      fontSize: 13,
      marginBottom: 12,
    },
    modalHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginBottom: 14,
      lineHeight: 17,
    },
    fieldLabel: {
      fontSize: 12,
      fontFamily: theme.font.roundedMedium,
      color: theme.colors.textMuted,
      marginBottom: 6,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    toggleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      minHeight: 40,
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    noteInput: { minHeight: 56, textAlignVertical: 'top', paddingTop: 12 },
    // The account choices as one card, a row each with a hairline between.
    // One rounded card for the three choices, 12 below the chips above it like every gap in the sheet; the picked row's
    // fill is clipped to its corners.
    followGroup: {
      marginBottom: 12,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      overflow: 'hidden',
    },
    followOpt: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    followOptFirst: { borderTopWidth: 0 },
    followDot: {
      width: 16,
      height: 16,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: theme.colors.borderSoft,
      marginTop: 1,
    },
    followDotOn: { borderWidth: 5, borderColor: theme.colors.ink },
    followTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    followSub: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginTop: 2,
      lineHeight: 16,
    },
    followWarn: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textPrimary,
      backgroundColor: theme.colors.idGold,
      borderRadius: 16,
      padding: 10,
      marginBottom: 8,
    },
    letterNote: {
      fontFamily: theme.font.body,
      fontStyle: 'italic',
      fontSize: 13,
      color: theme.colors.textSecondary,
      lineHeight: 19,
      marginBottom: 16,
    },
  })
);
