import { useContext } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { Appear } from '@/components/Appear';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SkyHeader } from '@/features/home/SkyHeader';
import { HomeWallpaper } from '@/features/home/HomeWallpaper';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { errorBannerStyles, SCREEN } from './screenStyles';

/**
 * Initial fetch failure: show an honest, recoverable state instead of invented empty data. A whole screen carries its
 * name in the header; `embedded` is the red banner the other screens show above what they have, and its title is what
 * could not be loaded ("your investments").
 */
export function ScreenLoadError({
  title,
  message,
  onRetry,
  embedded = false,
  showBack = true,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  embedded?: boolean;
  /** Off when the failed screen is a tab: there is nothing to go back to. */
  showBack?: boolean;
}) {
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  if (embedded)
    return (
      <Appear style={styles.errorBanner} accessibilityLiveRegion="polite">
        <Text style={styles.errorTitle}>Couldn’t load {title}</Text>
        <Text style={styles.errorDetail}>{message}</Text>
        <PrimaryButton title="Retry" compact variant="secondary" onPress={onRetry} />
      </Appear>
    );
  const content = (
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header" accessibilityLiveRegion="polite">
        Couldn’t load your data
      </Text>
      <Text style={styles.message}>{message}</Text>
      <PrimaryButton title="Retry" variant="secondary" onPress={onRetry} />
    </View>
  );
  return (
    <View style={styles.page}>
      <HomeWallpaper />
      <SkyHeader title={title} showBack={showBack} hideUser wallpaper />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 24 }}>{content}</ScrollView>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    ...errorBannerStyles('section'),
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
