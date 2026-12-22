import { Appear } from '@/components/Appear';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { styles } from './transactions.styles';

/** Under the header, at the top of the list: a load that failed, or totals or value updates that couldn't load. */
export function ActivityBanners({
  loadError,
  comparisonFailed,
  notesFailed,
  onRetry,
  onRetryNotes,
}: {
  loadError: string | null;
  comparisonFailed: boolean;
  notesFailed: boolean;
  onRetry: () => void;
  onRetryNotes: () => void;
}) {
  return (
    <>
      {loadError && (
        <Appear style={styles.errorBanner}>
          <Text style={styles.errorTitle}>Couldn’t load your transactions</Text>
          <Text style={styles.errorDetail}>{loadError}</Text>
          <PrimaryButton title="Try again" compact variant="secondary" onPress={onRetry} />
        </Appear>
      )}

      {comparisonFailed && !loadError && (
        <Appear style={styles.errorBanner}>
          <Text style={styles.errorTitle}>Couldn’t refresh the period comparison</Text>
          <Text style={styles.errorDetail}>Spending and entries are still available.</Text>
          <PrimaryButton title="Try again" compact variant="secondary" onPress={onRetry} />
        </Appear>
      )}
      {notesFailed && (
        <Appear style={styles.errorBanner}>
          <Text style={styles.errorTitle}>Couldn’t load investment value updates</Text>
          <PrimaryButton title="Try again" compact variant="secondary" onPress={onRetryNotes} />
        </Appear>
      )}
    </>
  );
}
