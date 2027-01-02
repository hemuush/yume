import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Tabs, router, useNavigation, usePathname, useRoute } from 'expo-router';
import { theme } from '@/constants/theme';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { schemeScreenLayout, useSchemeVersion } from '@/theme/SchemeBoundary';

/** Built in the background once Home has settled, so the first tap on it is instant. */
const PRELOADED_TABS = ['/transactions'] as const;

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

const noTabBar = () => null;

const TabNavigator = memo(function TabNavigator() {
  // Draws the tabs again when the colour mode changes (their scene colour is read here).
  useSchemeVersion();
  // Opening Activity from a pushed screen (You, Reports, a category) stacks a second set of tabs over it. With no
  // bar, Back there has to return to that screen, so it keeps only what was visited. The first set keeps Home
  // underneath, even when a link opens straight on Activity.
  const navigation = useNavigation();
  const route = useRoute();
  const [stacked] = useState(() => {
    const first = navigation.getState()?.routes[0]?.key;
    return first != null && first !== route.key;
  });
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
      // No bar: Home is the app's one screen, and everything opens from it. Back from Activity returns to where it
      // was opened from.
      tabBar={noTabBar}
      backBehavior={stacked ? 'history' : 'firstRoute'}
      screenOptions={screenOptions}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Activity' }} />
      {/* Add and Plan only redirect old links. */}
      <Tabs.Screen name="add" options={{ title: 'Add' }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
    </Tabs>
  );
});
