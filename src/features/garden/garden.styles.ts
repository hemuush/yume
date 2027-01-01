import { SCREEN } from '@/components/screenStyles';
import { StyleSheet } from 'react-native';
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
    introHint: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textSecondary,
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
    },
  })
);
