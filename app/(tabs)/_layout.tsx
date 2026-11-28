import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Animated } from 'react-native';
import { Tabs, router, usePathname } from 'expo-router';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { RepeatEntrySheet } from '@/features/home/RepeatEntrySheet';
import { PillTabBar } from '@/components/PillTabBar';
import { openAdd } from '@/lib/openAdd';
import { HomeStartupContext } from '@/lib/HomeStartupContext';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { schemeScreenLayout, useSchemeVersion } from '@/theme/SchemeBoundary';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';

/** The tabs built in the background once Home has settled, so the first tap on each is instant. */
const PRELOADED_TABS = ['/transactions', '/plan', '/reports'] as const;

const TAB_TRANSITION = {
  animation: 'fade',
  transitionSpec: {
    animation: 'timing',
    config: { duration: DURATIONS.tabSwitch, easing: EASE_OUT },
  },
  sceneStyleInterpolator: ({ current }: { current: { progress: Animated.Value } }) => ({
    sceneStyle: {
      opacity: current.progress.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: [0.24, 1, 0.24],
        extrapolate: 'clamp',
      }),
    },
  }),
} as const;

export default function TabsLayout() {
  const [repeatSheetVisible, setRepeatSheetVisible] = useState(false);
  const schemeVersion = useSchemeVersion();
  const reduceMotion = useReduceMotion();
  const sceneColor = theme.colors.background;
  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      sceneStyle: { backgroundColor: sceneColor },
      ...(reduceMotion ? { animation: 'none' as const } : TAB_TRANSITION),
    }),
    [reduceMotion, sceneColor]
  );
  const { homeReady } = useContext(HomeStartupContext);
  const initialTabReady = usePathname() !== '/' || homeReady;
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
    <>
      <Tabs
        // Each tab is drawn again when the colour mode changes; the bar above does so itself.
        screenLayout={schemeScreenLayout}
        // Plain views, not native screens: Android's native screen container cross-faded tabs (~100 ms) even with
        // animation 'none', showing both screens and every card's shadow through them (seen frame by frame).
        detachInactiveScreens={false}
        // The floating pill (PillTabBar): four tabs in a frosted pill and a round Add beside it.
        tabBar={(props) => (
          <PillTabBar
            {...props}
            // Never navigate to the "add" route itself (it only holds a slot); Add is pushed onto the Stack.
            onAdd={() => {
              haptics.tap();
              void openAdd();
            }}
            // Long-press: the "Log again" sheet, the user's most repeated entries saved for today in one tap.
            onAddLongPress={() => setRepeatSheetVisible(true)}
          />
        )}
        screenOptions={screenOptions}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="transactions" options={{ title: 'Activity' }} />
        {/* Kept as a route so old links to /add still resolve; the bar draws Add as its own button. */}
        <Tabs.Screen name="add" options={{ title: 'Add' }} />
        {/* Plan replaced a Borrowed & Lent tab — Loans and Friends & Family
          are tiles on Plan beside budgets, goals and recurring. */}
        <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
        <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
      </Tabs>
      <RepeatEntrySheet
        key={schemeVersion}
        visible={repeatSheetVisible}
        onClose={() => setRepeatSheetVisible(false)}
      />
    </>
  );
}
