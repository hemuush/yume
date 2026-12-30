import { useLayoutEffect } from 'react';
import { holdScheme } from './scheme';

/** Keeps the colour mode as it is while something with typed text in it is open (see `holdScheme`). */
export function useHoldScheme(open = true): void {
  useLayoutEffect(() => (open ? holdScheme() : undefined), [open]);
}
