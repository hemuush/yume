import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { FIELD_LABEL } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Savings Goals screen and its GoalTile / AddGoalModal /
// ContributeModal / GoalDetailModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },

    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginHorizontal: SCREEN.gutter,
      marginTop: 8,
    },
    // A slim dashed row under the grid, as on Budgets, so it never grows into an empty card.
    newTile: {
      flexBasis: '100%',
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: theme.radius.xl,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: theme.colors.home.edge,
    },
    newText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.action },
    tabsSpace: { height: 68 },
    tileSkeleton: {
      flexGrow: 1,
      flexBasis: '47%',
      minHeight: 128,
      justifyContent: 'space-between',
      padding: 12,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
    },
    tileSkeletonWide: { flexBasis: '100%' },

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
    fieldLabel: { ...FIELD_LABEL, marginBottom: 6 },
    // Beside a switch: centred on it, so no gap below.
    toggleLabel: FIELD_LABEL,
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    toggleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    noteInput: { minHeight: 56, textAlignVertical: 'top', paddingTop: 12 },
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
      minHeight: theme.accessibility.minTouchTarget,
      paddingHorizontal: 12,
      paddingVertical: 12,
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
    followDotOn: { borderWidth: 5, borderColor: theme.colors.action },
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
      borderRadius: theme.radius.lg,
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
