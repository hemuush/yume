import { Stack, router, type Href, usePathname, useRootNavigationState } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  ActivityIndicator,
  StyleSheet,
  AppState,
  Linking,
  AppStateStatus,
  Platform,
} from 'react-native';
import { Text } from '@/components/Text';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
// Scoped per-weight imports (not the package root) so Metro bundles only the font files used; the root
// import pulls in every weight of the family.
import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { SpaceMono_400Regular } from '@expo-google-fonts/space-mono/400Regular';
import { SpaceMono_700Bold } from '@expo-google-fonts/space-mono/700Bold';
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka/500Medium';
import { Fredoka_600SemiBold } from '@expo-google-fonts/fredoka/600SemiBold';
import { getDb } from '@/db/client';
import { DURATIONS } from '@/lib/motionTimings';
import { linkedPath } from '@/lib/linkedPath';
import { shouldRelock } from '@/lib/appLock';
import { useScreenCaptureProtection } from '@/hooks/useScreenCaptureProtection';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { CaptureProtectionScreen } from '@/components/CaptureProtectionScreen';
import { CaptureReleaseFeedback } from '@/components/CaptureReleaseFeedback';
import { AppLockSaveFeedback } from '@/components/AppLockSaveFeedback';
import {
  getHasOnboarded,
  setHasOnboarded,
  getAppLockEnabled,
  getHideSensitiveAmounts,
  getAppearance,
} from '@/db/settings';
import { listAccounts, listTransactions } from '@/db/ledger';
import { runAppMaintenance } from '@/lib/runAppMaintenance';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import {
  askNotificationPermissionOnce,
  ensureAndroidChannel,
  cancelLegacyScheduledNotifications,
  subscribeToNotificationTaps,
} from '@/lib/notifications';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { refreshAllWidgets } from '@/widgets/notifyWidgets';
import { PrivacyProvider } from '@/theme/PrivacyContext';
import { AppearanceProvider } from '@/theme/AppearanceContext';
import { AppStatusBar } from '@/theme/AppStatusBar';
import { stackScreenLayout, useSchemeVersion } from '@/theme/SchemeBoundary';
import { AppLockProvider, useAppLock } from '@/lib/AppLockContext';
import { UndoToastProvider } from '@/components/UndoToast';
import { MilestoneNoteProvider, BudgetMonthWatcher } from '@/components/MilestoneNote';
import { AppDialogHost } from '@/components/AppDialog';
import { restoreDefaultAppIcon } from '@/lib/appIcon';
import { LockScreen } from '@/components/LockScreen';
import { Onboarding } from '@/features/onboarding/Onboarding';
import { theme } from '@/constants/theme';
import { ColumnFrame } from '@/components/ColumnFrame';
import { PrimaryButton } from '@/components/PrimaryButton';
import { errorMessage } from '@/lib/errorMessage';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Anchors deep links into pushed screens (Next Due widget, Quick Add) on cold start to the tabs, so Home
 * sits underneath and Back lands there instead of exiting the app. In-app navigation is unchanged.
 */
export const unstable_settings = {
  anchor: '(tabs)',
};

// The splash stays up until the first screen is ready, in place of a spinner and then a half-loaded Home.
void SplashScreen.preventAutoHideAsync().catch(() => {});
const SPLASH_LIMIT_MS = 4000;

/**
 * The colour mode is decided above everything, so even the first spinner (or a failed start) is drawn in the right mode
 * instead of cream flashing on a dark phone; the saved choice replaces the phone's setting as soon as it is read.
 */
export default function RootLayout() {
  // A start that stalls must not leave the splash up for good: whatever is drawn by then is shown.
  useEffect(() => {
    const timer = setTimeout(() => SplashScreen.hide(), SPLASH_LIMIT_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <AppearanceProvider>
      <RootGate />
    </AppearanceProvider>
  );
}

function RootGate() {
  useSchemeVersion();
  const [dbReady, setDbReady] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [initialLocked, setInitialLocked] = useState(false);
  // Bumped by "Retry" so the startup effect runs again after a failed database start.
  const [startAttempt, setStartAttempt] = useState(0);
  const [fontsLoaded, fontsError] = useFonts({
    Archivo_400Regular,
    Archivo_600SemiBold,
    Archivo_700Bold,
    SpaceMono_400Regular,
    SpaceMono_700Bold,
    Fredoka_500Medium,
    Fredoka_600SemiBold,
  });

  useEffect(() => {
    let cancelled = false;
    getDb()
      .then(async () => {
        if (cancelled) return;
        setDbReady(true);
        // Prime masking and the colour mode before mounting any screen, including an unlocked cold launch, so
        // nothing is drawn in the wrong mode and then corrected.
        const [locked, , alreadyOnboarded] = await Promise.all([
          getAppLockEnabled(),
          getHideSensitiveAmounts(),
          getHasOnboarded(),
          // Only looks: a failed read must not hold the app back, it simply follows the phone.
          getAppearance().catch(() => 'system'),
        ]);
        if (cancelled) return;
        setInitialLocked(locked);
        if (alreadyOnboarded) {
          setNeedsOnboarding(false);
          return;
        }
        // The flag can be unset on an existing install (added this version); real data is more reliable, so
        // a tester with accounts/transactions never sees onboarding just because the flag is unwritten.
        const [accs, tx] = await Promise.all([listAccounts(), listTransactions({ limit: 1 })]);
        const hasExistingData = accs.length > 0 || tx.length > 0;
        if (hasExistingData) await setHasOnboarded(true);
        if (cancelled) return;
        setNeedsOnboarding(!hasExistingData);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [startAttempt]);

  useEffect(() => {
    if (error) SplashScreen.hide();
  }, [error]);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Database failed to start</Text>
        <Text style={styles.errorDetail}>{error}</Text>
        <PrimaryButton
          title="Retry"
          onPress={() => {
            // getDb() clears its cached failure, so a second call really does retry the setup.
            setError(null);
            setStartAttempt((n) => n + 1);
          }}
          style={styles.retry}
        />
      </View>
    );
  }

  // On font-load failure, proceed with Metro's fallback font (visibly different, never blank/stuck) rather
  // than trapping every screen behind an infinite spinner.
  if (!dbReady || (!fontsLoaded && !fontsError) || needsOnboarding === null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardProvider>
      <SafeAreaProvider>
        <AppLockProvider initialLockEnabled={initialLocked}>
          <PrivacyProvider>
            <ColumnFrame>
              <AppGate needsOnboarding={needsOnboarding} initialLocked={initialLocked} />
            </ColumnFrame>
          </PrivacyProvider>
        </AppLockProvider>
      </SafeAreaProvider>
    </KeyboardProvider>
  );
}

function AppGate({ needsOnboarding, initialLocked }: { needsOnboarding: boolean; initialLocked: boolean }) {
  const { lockEnabled } = useAppLock();
  const [isLocked, setIsLocked] = useState(initialLocked);
  const [showOnboarding, setShowOnboarding] = useState(needsOnboarding);
  const capture = useScreenCaptureProtection(lockEnabled);

  // A tapped notification's screen (NOTIFICATION_ROUTES) waits until it can show: unlocked, past
  // onboarding, navigator mounted (not while the lock screen replaces the tree); earlier is lost or hidden.
  const navState = useRootNavigationState();
  const navReady = !!navState?.key;
  // A widget, shortcut or share link that the lock screen replaced waits here the same way.
  const [pendingRoute, setPendingRoute] = useState<Href | null>(null);
  const lockedRef = useRef(initialLocked);
  useEffect(() => {
    lockedRef.current = isLocked;
  }, [isLocked]);
  useEffect(() => subscribeToNotificationTaps(setPendingRoute), []);
  useEffect(() => {
    if (!pendingRoute || isLocked || showOnboarding || !navReady || capture.isBlocked) return;
    // Next tick, not this render: right after unlocking the navigator is remounting. If opening still
    // fails, the app simply stays where it opened.
    const timer = setTimeout(() => {
      setPendingRoute(null);
      try {
        // navigate, not push: already on that screen (or a tab) it goes there instead of stacking a copy.
        router.navigate(pendingRoute);
      } catch (e) {
        console.warn('Couldn’t open the notification’s screen:', e);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [pendingRoute, isLocked, showOnboarding, navReady, capture.isBlocked]);

  const pathname = usePathname();
  const contentUp = !capture.isBlocked && !isLocked && !showOnboarding;
  const [homeReady, setHomeReady] = useState(false);
  const markHomeReady = useCallback(() => setHomeReady(true), []);
  const homeStartup = useMemo(() => ({ homeReady, markHomeReady }), [homeReady, markHomeReady]);
  const initialContentReady = contentUp && navReady && (pathname !== '/' || homeReady);
  // The lock screen, onboarding and the capture check are complete as soon as they are drawn.
  useEffect(() => {
    if (!contentUp || initialContentReady) SplashScreen.hide();
  }, [contentUp, initialContentReady]);
  const coldWorkStarted = useRef(false);
  useEffect(() => {
    if (coldWorkStarted.current) return;
    let stopped = false;
    const schedule = () => {
      runWhenIdle(() => {
        if (stopped || coldWorkStarted.current) return;
        coldWorkStarted.current = true;
        void ensureAndroidChannel().catch(() => {});
        void cancelLegacyScheduledNotifications().catch((err) =>
          console.error('Legacy notification cleanup failed:', err)
        );
        // Maintenance catches up recurring entries, rebuilds a stale reminder plan, then takes a backup if due.
        void runAppMaintenance().catch((err) => console.error('App maintenance failed:', err));
      });
    };
    // Keep startup maintenance working even if the user stays on the lock screen or Home never finishes loading.
    const fallback = initialContentReady ? undefined : setTimeout(schedule, 5000);
    if (initialContentReady) schedule();
    return () => {
      stopped = true;
      clearTimeout(fallback);
    };
  }, [initialContentReady]);

  // Wait for the first screen before asking once for notification permission.
  const askedPermission = useRef(false);
  useEffect(() => {
    if (askedPermission.current || !initialContentReady) return;
    askedPermission.current = true;
    void askNotificationPermissionOnce().catch((err) =>
      console.warn('Asking for notification permission failed:', err)
    );
  }, [initialContentReady]);

  // Applying screen protection (turning the lock on from Settings) unmounts the navigator, so it would come
  // back on Home. Remember the screen that was open and go back to it once the tree is mounted again.
  const lastScreen = useRef<string | null>(null);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  useEffect(() => {
    if (contentUp) lastScreen.current = pathname;
  }, [contentUp, pathname]);
  useEffect(() => {
    if (capture.isBlocked && lastScreen.current && lastScreen.current !== '/') {
      // The lock is switched from Settings, which shares its screen with "You": the path alone would reopen that tab.
      const screen =
        lastScreen.current === '/you' || lastScreen.current === '/profile'
          ? `${lastScreen.current}?tab=settings`
          : lastScreen.current;
      setReturnTo((previous) => previous ?? screen);
    }
  }, [capture.isBlocked]);
  useEffect(() => {
    if (!returnTo || !contentUp || !navReady) return;
    // Next tick, like a tapped notification: the navigator is remounting. A notification's screen wins.
    const timer = setTimeout(() => {
      setReturnTo(null);
      if (pendingRoute) return;
      try {
        router.navigate(returnTo);
      } catch (e) {
        console.warn('Couldn’t go back to the screen that was open:', e);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [returnTo, contentUp, navReady, pendingRoute]);

  // Re-arms the lock when the app returns after being away (shouldRelock: real backgrounding, ≥1 minute).
  // Reads `lockEnabled` from shared context so the Settings toggle applies next cycle.
  useEffect(() => {
    if (!lockEnabled) return;
    let backgroundedAt: number | null = null;
    // A link that brings the app back opens its screen just before the lock replaces the navigator, losing it.
    let arrived: Href | null = null;
    const links = Linking.addEventListener('url', ({ url }) => {
      const path = linkedPath(url) as Href | null;
      if (!path) return;
      if (lockedRef.current) setPendingRoute(path);
      else if (backgroundedAt !== null) arrived = path;
    });
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background') backgroundedAt ??= Date.now();
      if (next === 'active') {
        if (shouldRelock(backgroundedAt, Date.now())) {
          lockedRef.current = true;
          setIsLocked(true);
          if (arrived) setPendingRoute(arrived);
        }
        arrived = null;
        backgroundedAt = null;
      }
    });
    return () => {
      sub.remove();
      links.remove();
    };
  }, [lockEnabled]);

  // Kept apart from the lock effect (runs only with app-lock on). Real 'background' (not 'inactive')
  // refreshes home-screen widgets (30-min refresh is too slow); foreground runs the daily backup and posts
  // recurring entries that fell due while away (Android can keep Yume alive for days without a cold start).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background') {
        void refreshAllWidgets();
        // Put back only once the app is out of sight: some launchers restart the app while they refresh it. (An
        // earlier version could switch the launcher icon to a theme's; there is one theme now.)
        void restoreDefaultAppIcon();
      }
      if (next === 'active' && coldWorkStarted.current) {
        runWhenIdle(() => {
          void runAppMaintenance().catch((err) => console.error('App maintenance failed:', err));
        });
      }
    });
    return () => sub.remove();
  }, []);

  // Public authentication stays mounted while protection recovers; financial/onboarding content does not.
  if (capture.isBlocked && !(isLocked && !showOnboarding)) {
    return (
      <ErrorBoundary>
        <AppStatusBar />
        <CaptureProtectionScreen
          status={capture.status === 'failed' ? 'failed' : 'checking'}
          onRetry={capture.retry}
        />
      </ErrorBoundary>
    );
  }

  if (showOnboarding) {
    return (
      <ErrorBoundary>
        <AppStatusBar />
        <Onboarding onDone={() => setShowOnboarding(false)} />
        <AppDialogHost />
      </ErrorBoundary>
    );
  }

  if (isLocked) {
    // Replaces the whole tree rather than overlaying it — the real screens
    // stay unmounted while locked, not just visually covered.
    return (
      <ErrorBoundary>
        <AppStatusBar />
        <LockScreen onUnlocked={() => setIsLocked(false)} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppStatusBar />
      {/* Yume’s own confirm/notice dialog, shown by showAlert() anywhere in the app. Never over the lock
          screen: a dialog is its own window, so it would sit on top of it with working buttons. */}
      <AppDialogHost />
      <AppLockSaveFeedback />
      <CaptureReleaseFeedback protection={capture} />
      <UndoToastProvider>
        <MilestoneNoteProvider>
          {/* freezeOnBlur is left OFF: with it on (the navigator default), a
            blurred screen’s React tree is suspended and can miss context
            updates that happen while it’s off-screen — e.g. toggling "hide
            amounts" from the Profile header left the Settings switch showing
            the old state until a full remount. The screens here are light, so
            keeping them live costs little. */}
          <HomeStartupContext.Provider value={homeStartup}>
            <AppStack />
          </HomeStartupContext.Provider>
          <BudgetMonthWatcher />
        </MilestoneNoteProvider>
      </UndoToastProvider>
    </ErrorBoundary>
  );
}

// Route bookkeeping in AppGate should not recreate every screen option on a push or tab switch.
const AppStack = memo(function AppStack() {
  useSchemeVersion();
  const reduceMotion = useReduceMotion();
  return (
    <Stack
      // Each pushed screen is drawn again when the colour mode changes (the tabs do their own).
      screenLayout={stackScreenLayout}
      screenOptions={{
        headerShown: false,
        // The page colour behind every pushed screen: without it the navigator's own light theme shows through
        // a slide or a swipe back, a flash that dark mode makes obvious.
        contentStyle: { backgroundColor: theme.colors.background },
        // A slide keeps each screen solid: a fade showed both screens through each other.
        animation: reduceMotion ? 'none' : 'slide_from_right',
        animationDuration: Platform.OS === 'ios' ? DURATIONS.screen : undefined,
        freezeOnBlur: false,
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="categories" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="backup" />
      <Stack.Screen name="export" />
      <Stack.Screen name="investments" />
      <Stack.Screen name="notification-settings" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="add-transaction" />
      <Stack.Screen name="add-chat" />
      <Stack.Screen name="split" />
      <Stack.Screen name="recurring" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="people" />
      <Stack.Screen name="tidy-up" />
      <Stack.Screen name="garden" />
      <Stack.Screen name="budgets" />
      <Stack.Screen name="savings-goals" />
      <Stack.Screen name="category/[id]" />
      <Stack.Screen name="loans" />
      <Stack.Screen name="recently-deleted" />
    </Stack>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
      padding: 24,
    },
    errorText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.expenseText,
      marginBottom: 8,
    },
    errorDetail: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    retry: { marginTop: 20, alignSelf: 'center', minWidth: 160 },
  })
);
