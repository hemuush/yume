import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs, router, usePathname } from 'expo-router';
import { theme } from '@/constants/theme';
import { PillTabBar } from '@/components/PillTabBar';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { SchemeBoundary, useSchemeVersion } from '@/theme/SchemeBoundary';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { DURATIONS } from '@/lib/motionTimings';
import { SolidFade } from '@/components/SolidFade';

/** The tabs built in the background once Home has settled, so the first tap on each is instant. */
const PRELOADED_TABS = ['/transactions', '/you', '/plan', '/reports'] as const;

const TAB_PATHS = {
  '/': 'index',
  '/transactions': 'transactions',
  '/you': 'you',
  '/plan': 'plan',
  '/reports': 'reports',
} as const;

export default function TabsLayout() {
  // Draws the tabs again when the colour mode changes (their scene colour is read here).
  useSchemeVersion();
  const reduceMotion = useReduceMotion();
  const sceneColor = theme.colors.background;
  const pathname = usePathname();
  const tab = TAB_PATHS[pathname as keyof typeof TAB_PATHS];
  const [arrival, setArrival] = useState({ tab, sequence: 0 });
  if (tab && tab !== arrival.tab) {
    // Pushed pages do not change the selected tab, so returning to it does not replay the reveal.
    setArrival({ tab, sequence: arrival.sequence + (arrival.tab ? 1 : 0) });
  }
  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      sceneStyle: { backgroundColor: sceneColor },
      animation: 'none' as const,
    }),
    [sceneColor]
  );
  const screenLayout = useMemo(
    () =>
      function TabSceneLayout({ route, children }: { route: { name: string }; children: ReactNode }) {
        return (
          <View style={{ flex: 1 }}>
            <SchemeBoundary>{children}</SchemeBoundary>
            {arrival.sequence > 0 && arrival.tab === route.name && (
              <SolidFade
                key={arrival.sequence}
                play={!reduceMotion}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
                coverColor={sceneColor}
                coverOpacity={0.65}
                duration={DURATIONS.tabSwitch}
              />
            )}
          </View>
        );
      },
    [arrival, reduceMotion, sceneColor]
  );
  const { homeReady } = useContext(HomeStartupContext);
  const initialTabReady = pathname !== '/' || homeReady;
  const nextTab = useRef(0);
  useEffect(() => {
    if (!initialTabReady) return;
    // One at a time, each on an idle moment, so building them never stalls what is on screen. Stops when the tabs go
    // (a restore resets the app): a late one would build a tab for a navigator that is gone.
    let stopped = false;
    const next = () => {
      if (stopped || nextTab.current >= PRELOADED_TABS.length) return;
      runWhenIdle(() => {
        if (stopped) return;
        router.prefetch(PRELOADED_TABS[nextTab.current]);
        nextTab.current += 1;
        next();
      }, 4000);
    };
    next();
    return () => {
      stopped = true;
    };
  }, [initialTabReady]);

  return (
    <Tabs
      // Each tab is drawn again when the colour mode changes; the bar above does so itself.
      screenLayout={screenLayout}
      // Plain views, not native screens: Android's native screen container cross-faded tabs (~100 ms) even with
      // animation 'none', showing both screens and every card's shadow through them (seen frame by frame).
      detachInactiveScreens={false}
      // The floating pill (PillTabBar): Home, Activity and You in a frosted pill.
      tabBar={(props) => <PillTabBar {...props} />}
      screenOptions={screenOptions}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Activity' }} />
      <Tabs.Screen name="you" options={{ title: 'You' }} />
      {/* Add, Plan and Reports are routes the bar draws no tab for (PillTabBar shows only Home, Activity and You). */}
      <Tabs.Screen name="add" options={{ title: 'Add' }} />
      {/* Plan and Reports are reached from You: still routes (with their own tabs scenes), not tabs of their own. */}
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
      <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
    </Tabs>
  );
}
