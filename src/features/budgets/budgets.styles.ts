import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { listScreenStyles } from '@/features/shared/listScreenStyles';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';

// Shared by the Budgets screen, BudgetRow, and AddBudgetModal.
export const styles = themedStyles(() =>
  StyleSheet.create({
    ...listScreenStyles(),

    newRow: {
      minHeight: 46,
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: 16,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: homeInk.rest,
    },
    newText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },

    lapsedCard: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 8,
      paddingLeft: 12,
      paddingRight: 8,
      paddingVertical: 8,
      borderRadius: 14,
      // A warm frost: the gold tint let through the glass, so it reads as a note on the wallpaper.
      backgroundColor: theme.colors.dueRow,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    lapsedHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    lapsedHeadText: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
    lapsedTitle: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    lapsedNames: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    lapsedChevron: { width: 32, height: 34, alignItems: 'center', justifyContent: 'center' },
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
      minHeight: 34,
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.colors.action,
    },
    continueBtnText: { fontSize: 13, fontFamily: theme.font.roundedBold, color: theme.colors.surface },

    // Self-padded like RecentTransactionRow: BudgetRow renders in this listCard on Profile's "You" tab but
    // also in Home's unpadded card, so it can't rely on a container for its horizontal inset.
    rowContainer: { flexDirection: 'row', alignItems: 'flex-start', paddingRight: 4 },
    row: { flex: 1, minWidth: 0, paddingVertical: 8, paddingHorizontal: 14 },
    rowWithMenu: { paddingRight: 4 },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
    rowHead: {
      flexShrink: 0,
      maxWidth: '45%',
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    rowHeadOver: { color: theme.colors.expenseText },
    rowHeadStacked: { maxWidth: '100%', marginTop: 4 },
    rowCaption: {
      marginTop: 8,
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    moreBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 0,
      borderColor: theme.colors.borderSoft,
      backgroundColor: 'transparent',
    },
    rowNameBlock: { flex: 1, minWidth: 0 },
    rowNameStacked: { minWidth: 0 },
    rowName: { fontSize: 15, fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
    rowParent: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, marginTop: 1 },
    rowPace: { fontFamily: theme.font.bodyBold, fontSize: 11, color: theme.colors.incomeText },
    rowPaceAhead: { color: theme.colors.warnInk },

    toggleRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      alignItems: 'center',
      minHeight: 44,
      marginBottom: 14,
    },
    rolloverCopy: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
    pickerGap: { marginBottom: 12 },
  })
);
