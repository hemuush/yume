import { SCREEN } from '@/components/screenStyles';
import { StyleSheet } from 'react-native';
import { FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    sceneSkeleton: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      paddingVertical: 16,
    },
    skeletonPot: { flex: 1, alignItems: 'center', gap: 6 },
    todayRow: { alignItems: 'center', marginHorizontal: SCREEN.gutter, marginTop: 16 },
    todayText: { maxWidth: '100%' },
    todayFigure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 24,
      textAlign: 'center',
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    summaryGoal: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    editGoal: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
    editGoalText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    introHint: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textSecondary,
      marginHorizontal: SCREEN.gutter,
      marginTop: 4,
    },
  })
);
