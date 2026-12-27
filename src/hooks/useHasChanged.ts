import { useState } from 'react';

/**
 * False until `value` first differs from what it was when the component appeared, true from then on. For a keyed
 * `SolidFade`: switching a tab or filter fades, while the screen arriving does not fade a second time inside itself.
 */
export function useHasChanged(value: unknown): boolean {
  const [first] = useState(value);
  const [changed, setChanged] = useState(false);
  const now = changed || value !== first;
  if (now && !changed) setChanged(true);
  return now;
}
