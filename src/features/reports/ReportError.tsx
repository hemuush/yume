import { StyleSheet, View } from 'react-native';
import { Appear } from '@/components/Appear';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { errorBannerStyles } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/** A part of the report that could not be read: the app's error banner, with its own retry. */
export function ReportError({
  title,
  detail,
  action,
  onRetry,
}: {
  title: string;
  detail: string | null;
  action: string;
  onRetry: () => void;
}) {
  return (
    <Appear accessibilityLiveRegion="polite">
      <View style={[s.errorBanner, s.fit]}>
        <Text style={s.errorTitle}>{title}</Text>
        <Text style={s.errorDetail}>{detail}</Text>
        <PrimaryButton title={action} variant="secondary" onPress={onRetry} style={s.retry} />
      </View>
    </Appear>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    ...errorBannerStyles('inline'),
    // The report's page already holds the gutter.
    fit: { marginHorizontal: 0 },
    retry: { marginTop: 8 },
  })
);
