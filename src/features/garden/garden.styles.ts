import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    // Same load-error banner shape as Notifications, Transactions, Loans and Recurring, kept consistent.
    errorBanner: {
      marginHorizontal: 16,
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
    sceneSkeleton: {
      height: 296,
      marginHorizontal: 16,
      borderRadius: 30,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      padding: 16,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    skeletonPot: { flex: 1, alignItems: 'center', gap: 6 },
    todayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginHorizontal: 26,
      marginTop: 10,
    },
    todayText: { flex: 1, minWidth: 0 },
    todayFigure: {
      fontFamily: theme.font.roundedBold,
      fontSize: 22,
      letterSpacing: -0.3,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    summaryGoal: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    editGoal: { minHeight: 44, paddingHorizontal: 4, justifyContent: 'center' },
    editGoalText: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: theme.colors.link },
    introHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginHorizontal: 26,
      marginTop: 4,
    },

    goalError: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.expenseText,
      marginBottom: 8,
    },
  })
);
