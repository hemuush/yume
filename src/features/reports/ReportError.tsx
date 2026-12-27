import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
import { errorBannerStyles } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { themedStyles } from '@/theme/themedStyles';

/** A part of Reports that couldn't be read, with what is wrong and a way to try again: the app's red error banner. */
export function ReportError({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail?: string | null;
  onRetry?: () => void;
}) {
  return (
    <View style={[styles.errorBanner, styles.flush]} accessibilityLiveRegion="polite">
      <Text style={styles.errorTitle}>{title}</Text>
      {!!detail && <Text style={styles.errorDetail}>{detail}</Text>}
      <PrimaryButton title="Retry" compact variant="secondary" onPress={onRetry} style={styles.retry} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    ...errorBannerStyles('inline'),
    // The report's page and its sheets already have their own side padding.
    flush: { marginHorizontal: 0 },
    retry: { marginTop: 10 },
  })
);
