import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { listScreenStyles } from '@/features/shared/listScreenStyles';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Budgets screen, LapsedBudgetsCard, and AddBudgetModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    ...listScreenStyles(),

    lapsedCard: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 12,
      padding: 14,
      borderRadius: theme.radius.xl,
      // A warm frost: the gold tint let through the glass, so it reads as a note on the wallpaper.
      backgroundColor: theme.colors.dueRow,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    lapsedHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    lapsedHeadText: { flexGrow: 1, flexBasis: 180, minWidth: 0 },
    lapsedTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    lapsedNames: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    lapsedChevron: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    lapsedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 10 },
    lapsedName: {
      flexGrow: 1,
      flexBasis: 100,
      minWidth: 0,
      fontSize: 13,
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textPrimary,
    },
    lapsedAmount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginRight: 8,
    },
    continueBtn: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.colors.action,
    },
    continueBtnText: { fontSize: 13, fontFamily: theme.font.roundedBold, color: theme.colors.surface },

    toggleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
      minHeight: 44,
      marginBottom: 14,
    },
    rolloverCopy: { flexGrow: 1, flexBasis: 180, minWidth: 0 },
    pickerGap: { marginBottom: 12 },
  })
);
