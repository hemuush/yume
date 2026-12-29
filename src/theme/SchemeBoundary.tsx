import { Fragment, useState, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SolidFade } from '@/components/SolidFade';
import { theme } from '@/constants/theme';
import { DURATIONS } from '@/lib/motionTimings';
import { NavBarShade } from '@/components/NavBarShade';
import { getSchemeVersion, subscribeScheme } from './scheme';

/**
 * Re-renders the component when the colour mode changes. A screen is redrawn by `SchemeBoundary`; anything that
 * sits outside the screens (a dialog host, a toast, the status bar) calls this instead.
 */
export function useSchemeVersion(): number {
  return useSyncExternalStore(subscribeScheme, getSchemeVersion, getSchemeVersion);
}

/**
 * Draws its children again, from scratch, whenever the colour mode changes, so every colour and every style sheet
 * is read in the new mode. Put around each screen (via the navigators' `screenLayout`), not around a navigator,
 * so where the person is in the app is kept.
 */
export function SchemeBoundary({ children }: { children: ReactNode }) {
  const version = useSchemeVersion();
  const background = theme.colors.background;
  // The page colour being left, so the redrawn screen can fade in from it.
  const [mode, setMode] = useState({ version, background, from: null as string | null });
  if (mode.version !== version) setMode({ version, background, from: mode.background });
  return (
    <>
      <Fragment key={version}>{children}</Fragment>
      {mode.from && (
        <SolidFade
          key={`fade-${mode.version}`}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          coverColor={mode.from}
          coverOpacity={1}
          duration={DURATIONS.grow}
        />
      )}
    </>
  );
}

/** For a navigator's `screenLayout`: every screen of it is wrapped in a `SchemeBoundary`. */
export function schemeScreenLayout({ children }: { children: ReactNode }) {
  return <SchemeBoundary>{children}</SchemeBoundary>;
}

/** Pushed screens with something of their own docked at the bottom, or (garden, profile) a number pad's shade. */
const OWN_BOTTOM = new Set(['add-transaction', 'add-chat', 'split', 'export', 'garden', 'profile']);

/**
 * For the root stack's `screenLayout`: every pushed screen is wrapped in a `SchemeBoundary`, except the one that
 * holds the tabs. That one keeps its navigator (and so the tab the person is on) mounted; the tabs wrap their own
 * screens with `schemeScreenLayout` and the tab bar subscribes by itself. A screen that is a plain list also gets
 * the page colour behind Android's navigation buttons.
 */
export function stackScreenLayout({ route, children }: { route: { name: string }; children: ReactNode }) {
  if (route.name === '(tabs)') return <>{children}</>;
  return (
    <SchemeBoundary>
      {children}
      {!OWN_BOTTOM.has(route.name) && <NavBarShade />}
    </SchemeBoundary>
  );
}
