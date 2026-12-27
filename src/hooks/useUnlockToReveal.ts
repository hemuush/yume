import { useCallback, useRef } from 'react';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useAppLock } from '@/lib/AppLockContext';
import { authenticate } from '@/lib/appLock';

/**
 * For actions that would show an amount "Hide amounts" is hiding. With App lock on they take the phone's own unlock
 * first, as the eye button does; `reveal` answers false when that fails, is cancelled, or is already being asked.
 */
export function useUnlockToReveal() {
  const { hideAmounts } = usePrivacy();
  const { lockEnabled } = useAppLock();
  const guarded = hideAmounts && lockEnabled;
  const asking = useRef(false);
  const reveal = useCallback(async (): Promise<boolean> => {
    if (!guarded) return true;
    if (asking.current) return false;
    asking.current = true;
    try {
      return await authenticate();
    } catch {
      return false;
    } finally {
      asking.current = false;
    }
  }, [guarded]);
  return { guarded, reveal };
}
