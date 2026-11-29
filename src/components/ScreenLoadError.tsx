import { useContext } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkyHeader } from '@/features/home/SkyHeader';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from './screenStyles';

/** Initial fetch failure: show an honest, recoverable state instead of invented empty data. */
export function ScreenLoadError({
  title,
  message,
  onRetry,
  embedded = false,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  embedded?: boolean;
}) {
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const content = (
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header" accessibilityLiveRegion="polite">
        Couldn’t load your data
      </Text>
      <Text style={styles.message}>{message}</Text>
      <PrimaryButton title="Retry" variant="secondary" onPress={onRetry} />
    </View>
  );
  if (embedded) return content;
  return (
    <View style={styles.page}>
      <HomeWallpaper />
      <SkyHeader title={title} showBack hideUser wallpaper />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 24 }}>{content}</ScrollView>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.colors.background },
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      padding: 14,
      gap: 10,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    heading: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.textPrimary },
    message: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
  })
);
