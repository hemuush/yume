import { ErrorBanner } from '@/components/ErrorBanner';
import { ScreenLoadError } from '@/components/ScreenLoadError';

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
        <ScreenLoadError
          title="your entries"
          message={loadError}
          onRetry={onRetry}
          embedded
          placement="inline"
        />
      )}

      {comparisonFailed && !loadError && (
        <ErrorBanner
          title="Couldn’t refresh the period comparison"
          detail="Spending and entries are still available."
          onRetry={onRetry}
          placement="inline"
        />
      )}
      {notesFailed && (
        <ErrorBanner
          title="Couldn’t load investment value updates"
          onRetry={onRetryNotes}
          placement="inline"
        />
      )}
    </>
  );
}
