import { createContext, type RefObject } from 'react';
import type { ViewInstance } from 'react-native';

/** Brings a view of the page or sheet around into view; returns the undo. Undefined where nothing scrolls it. */
export const RevealContext = createContext<
  ((node: RefObject<ViewInstance | null>) => () => void) | undefined
>(undefined);
