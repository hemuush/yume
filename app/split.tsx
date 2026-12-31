import type { ReactElement } from 'react';
import { SplitScreen } from '@/features/add/SplitScreen';
import { useHoldScheme } from '@/theme/useHoldScheme';

/** The split page, opened from Add's Split (see features/add/SplitScreen.tsx). */
export default function SplitRoute(): ReactElement {
  useHoldScheme();
  return <SplitScreen />;
}
