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
      marginTop: theme.layout.screenTopGap,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.borderSoft,
    },
    lapsedHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    lapsedHeadText: { flexGrow: 1, flexBasis: 180, minWidth: 0 },
    lapsedTitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    lapsedNames: {
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    lapsedAll: { alignSelf: 'flex-start', marginTop: 8 },
    lapsedChevron: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    lapsedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 10 },
    lapsedName: {
      flexGrow: 1,
      flexBasis: 100,
      minWidth: 0,
      fontSize: 15,
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textPrimary,
    },
    lapsedAmount: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginRight: 8,
    },
    continueBtn: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    continueBtnText: { fontSize: 13, fontFamily: theme.font.bodyBold, color: theme.colors.link },

    toggleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
      minHeight: 44,
      marginBottom: 14,
    },
    rolloverTitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    rolloverCopy: { flexGrow: 1, flexBasis: 180, minWidth: 0 },
    pickerGap: { marginBottom: 12 },
  })
);
