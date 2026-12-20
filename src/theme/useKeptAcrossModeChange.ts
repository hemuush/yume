import { useEffect, useState } from 'react';
import { getSchemeVersion, schemeChangedJustNow } from './scheme';

const kept = new Map<string, { version: number; value: unknown }>();

/**
 * `useState` for a small choice that should survive the screen being drawn again for a colour-mode change (the tab
 * a person is on): the value is picked up again only when the screen was made because the mode changed, never when
 * it is opened afresh, so leaving and coming back still starts from `initial`.
 */
export function useKeptAcrossModeChange<T>(key: string, initial: T) {
  const version = getSchemeVersion();
  const [value, setValue] = useState<T>(() => {
    const previous = kept.get(key);
    // Opening twice within the same theme is a new visit, even just after a switch.
    return previous?.version === version - 1 && schemeChangedJustNow() ? (previous.value as T) : initial;
  });
  useEffect(() => {
    kept.set(key, { version, value });
  }, [key, version, value]);
  return [value, setValue] as const;
}
