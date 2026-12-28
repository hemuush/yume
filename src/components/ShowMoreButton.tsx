import { StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** "Show N more" under a list drawn a page at a time. */
export function ShowMoreButton({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <ScaleButton onPress={onPress} accessibilityRole="button" style={styles.more} hitSlop={8}>
      <Text style={styles.moreText}>{`Show ${count} more`}</Text>
    </ScaleButton>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    more: {
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.primaryTint,
      alignSelf: 'center',
      marginTop: 10,
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: 8,
      paddingHorizontal: 16,
    },
    moreText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
  })
);
