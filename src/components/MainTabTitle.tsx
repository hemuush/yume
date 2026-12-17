import { Pressable, StyleSheet, View } from 'react-native';
import { HEADER } from '@/components/headerMetrics';
import { Text } from '@/components/Text';
import { YumeLogo } from '@/components/YumeLogo';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

/** A stable brand and title baseline as the content beneath the top row collapses. */
export function MainTabTitle({ title, onPress }: { title: string; onPress?: () => void }) {
  const content = (
    <>
      <YumeLogo size={26} />
      <Text style={styles.title} numberOfLines={1} accessibilityRole={onPress ? undefined : 'header'}>
        {title}
      </Text>
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, scroll to top`}
      onPress={onPress}
      style={withPressed(styles.row)}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: HEADER.actionSize, flexShrink: 1 },
    title: {
      fontFamily: theme.font.roundedBold,
      fontSize: 22,
      lineHeight: 28,
      letterSpacing: 0.2,
      color: theme.colors.ink,
      flexShrink: 1,
    },
  })
);
