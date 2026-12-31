import { useContext } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ErrorBanner, ErrorNotice, type BannerPlacement } from '@/components/ErrorBanner';
import { SkyHeader } from './SkyHeader';
import { HomeWallpaper } from './HomeWallpaper';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from './screenStyles';

/**
 * Initial fetch failure: show an honest, recoverable state instead of invented empty data. A whole screen carries its
 * name in the header; `embedded` is the notice the other screens show above what they have, and its title is what
 * could not be loaded ("your investments").
 */
export function ScreenLoadError({
  title,
  message,
  onRetry,
  embedded = false,
  placement,
  showBack = true,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  embedded?: boolean;
  /** The room around the embedded banner (see `ErrorBanner`). */
  placement?: BannerPlacement;
  /** Off when the failed screen is a tab: there is nothing to go back to. */
  showBack?: boolean;
}) {
  if (embedded)
    return (
      <ErrorBanner
        title={`Couldn’t load ${title}`}
        detail={message}
        onRetry={onRetry}
        placement={placement}
      />
    );
  return <FailedPage title={title} message={message} onRetry={onRetry} showBack={showBack} />;
}

/** The whole screen when nothing could be loaded: its header, then why and Retry. */
function FailedPage({
  title,
  message,
  onRetry,
  showBack,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  showBack: boolean;
}) {
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  return (
    <View style={styles.page}>
      <HomeWallpaper />
      <SkyHeader title={title} showBack={showBack} wallpaper />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 24 }}>
        <LoadErrorCard message={message} onRetry={onRetry} />
      </ScrollView>
    </View>
  );
}

/** Why nothing could be loaded, and Retry: for a screen that keeps a header of its own (Reports, with its period). */
export function LoadErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.notice}>
      <ErrorNotice
        title="Couldn’t load your data"
        detail={message}
        onRetry={onRetry}
        titleRole="header"
        live="polite"
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.colors.background },
    notice: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap },
  })
);
