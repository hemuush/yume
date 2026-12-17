import { memo, useContext, useEffect, useMemo, useRef } from 'react';
import { Tabs, router, usePathname } from 'expo-router';
import { theme } from '@/constants/theme';
import { PillTabBar } from '@/components/PillTabBar';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { schemeScreenLayout, useSchemeVersion } from '@/theme/SchemeBoundary';

/** The tabs built in the background once Home has settled, so the first tap on each is instant. */
const PRELOADED_TABS = ['/transactions', '/you'] as const;

export default function TabsLayout() {
  const pathname = usePathname();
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
      runWhenIdle(
        () => {
          if (stopped) return;
          router.prefetch(PRELOADED_TABS[nextTab.current]);
          nextTab.current += 1;
          next();
        },
        nextTab.current === 0 ? 350 : 4000
      );
    };
    next();
    return () => {
      stopped = true;
    };
  }, [initialTabReady]);

  return <TabNavigator />;
}

const TabNavigator = memo(function TabNavigator() {
  // Draws the tabs again when the colour mode changes (their scene colour is read here).
  useSchemeVersion();
  const sceneColor = theme.colors.background;
  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      sceneStyle: { backgroundColor: sceneColor },
      animation: 'none' as const,
    }),
    [sceneColor]
  );
  return (
    <Tabs
      // Each tab is drawn again when the colour mode changes; the bar above does so itself.
      screenLayout={schemeScreenLayout}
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
      {/* Add and the Plan redirect are routes the bar draws no tab for (PillTabBar shows only Home, Activity and You). */}
      <Tabs.Screen name="add" options={{ title: 'Add' }} />
      {/* Plan only redirects old links to Bills; Reports is reached from Home, a route with its own scene, not a tab. */}
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
    </Tabs>
  );
});
