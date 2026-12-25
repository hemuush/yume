import { ReactNode } from 'react';
import { SolidFade } from './SolidFade';

/**
 * The content of a screen that starts on placeholders: while it loads the placeholders show as they are, and when
 * the data arrives the real content fades in place (the same short plain fade as a Plan or
 * Reports tab swap), instead of cutting from grey bars to cards. The header and the wallpaper stay solid; only
 * what was loading changes. Off with the phone's reduce-motion setting.
 */
export function LoadFade({
  loaded,
  children,
}: {
  /** False while the placeholders show. */
  loaded: boolean;
  children: ReactNode;
}) {
  return <SolidFade play={loaded}>{children}</SolidFade>;
}
