import { useEffect } from 'react';
import { showAlert } from '@/components/AppDialog';
import type { ScreenCaptureProtection } from '@/hooks/useScreenCaptureProtection';

/** Reports release failures only beside the unlocked dialog host, without claiming screenshots are enabled. */
export function CaptureReleaseFeedback({ protection }: { protection: ScreenCaptureProtection }): null {
  const { isRequired, errorAttempt, retry } = protection;
  useEffect(() => {
    if (!isRequired && errorAttempt !== null) {
      showAlert(
        'Couldn’t update screenshot setting',
        'Android couldn’t update screenshot settings. Retry to apply your choice.',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Retry', onPress: retry },
        ]
      );
    }
  }, [isRequired, errorAttempt, retry]);
  return null;
}
