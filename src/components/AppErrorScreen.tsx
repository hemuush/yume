import { ScrollView, StyleSheet } from 'react-native';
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
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.container}>
      <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="assertive">
        {title}
      </Text>
      <Text style={styles.body}>
        {entriesSafe && 'Your entries are safe on this phone. '}
        Tap Retry, and if it keeps happening, close Yume and reopen it.
      </Text>
      <Text style={styles.detail}>{detail}</Text>
      <PrimaryButton title="Retry" onPress={onRetry} style={styles.retry} />
    </ScrollView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.colors.background },
    container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: theme.space.xxl },
    retry: { marginTop: 20, minWidth: 160 },
    title: {
      fontFamily: theme.font.roundedBold,
      fontSize: 17,
      color: theme.colors.textPrimary,
      textAlign: 'center',
      marginBottom: 8,
    },
    body: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginBottom: 14,
    },
    detail: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted, textAlign: 'center' },
  })
);
