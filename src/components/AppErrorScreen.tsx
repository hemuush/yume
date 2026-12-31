import { ScrollView, StyleSheet, View } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { Text } from './Text';
import { PrimaryButton } from './PrimaryButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { useSchemeVersion } from '@/theme/SchemeBoundary';

/** The whole app in place of a screen it could not draw: a crash, or data that would not open at the start. */
export function AppErrorScreen({
  title,
  detail,
  entriesSafe = false,
  onRetry,
}: {
  title: string;
  /** The error's own words, for a bug report. */
  detail: string;
  /** Say the entries are safe: only when the data did open, since a file that will not open can’t be vouched for. */
  entriesSafe?: boolean;
  onRetry: () => void;
}) {
  useSchemeVersion();
  // Not the hook: this can be drawn before there is a safe-area provider above it.
  const insets = initialWindowMetrics?.insets;
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: (insets?.top ?? 0) + theme.space.xxl,
          paddingBottom: (insets?.bottom ?? 0) + theme.space.xxl,
        },
      ]}
    >
      <View style={styles.middle}>
        <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="assertive">
          {title}
        </Text>
        <Text style={styles.body}>
          {entriesSafe && 'Your entries are safe on this phone. '}
          Tap Retry, and if it keeps happening, close Yume and reopen it.
        </Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <PrimaryButton title="Retry" onPress={onRetry} style={styles.retry} />
    </ScrollView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.colors.background },
    container: {
      flexGrow: 1,
      paddingHorizontal: theme.space.xxl,
    },
    middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 24 },
    retry: { width: '100%', maxWidth: 420, alignSelf: 'center' },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 22,
      lineHeight: 28,
      color: theme.colors.textPrimary,
      textAlign: 'center',
      marginBottom: 8,
    },
    body: {
      fontFamily: theme.font.body,
      fontSize: theme.typeSize.row,
      lineHeight: 22,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginBottom: 14,
    },
    detail: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textMuted,
      textAlign: 'center',
    },
  })
);
