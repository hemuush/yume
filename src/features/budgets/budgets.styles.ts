import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { listScreenStyles } from '@/features/shared/listScreenStyles';
import { SCREEN, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Shared by the Budgets screen, LapsedBudgetsCard, and AddBudgetModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    ...listScreenStyles(),

    lapsedCard: {
      ...tile(),
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      paddingVertical: 12,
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

    toggleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
      minHeight: 44,
      marginBottom: theme.space.group,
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
