/**
 * Runs the real Expo Router 58 (not a mock) with Yume's custom tab bar and discard guard. The router changed how
 * a custom tabBar is driven (emitter + navigateToTab instead of navigation) and how a blocked removal is
 * continued, so these checks stand in for tapping through the same paths on a phone.
 */
import { useEffect } from 'react';
import { Pressable, Text as RNText, View } from 'react-native';
import { Stack, Tabs, router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useDiscardGuard } from '@/features/add/useDiscardGuard';
import { showAlert } from '@/components/AppDialog';

jest.mock('react-native-keyboard-controller', () => ({
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
}));
jest.mock('@/lib/uiScale', () => ({ ...jest.requireActual('@/lib/uiScale'), useUiScale: () => 1 }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('./icons/TabIcons', () => ({
  HomeIcon: () => null,
  ActivityIcon: () => null,
  YouIcon: () => null,
}));

// expo-router/testing-library registers an empty Reanimated module when Reanimated's own mock cannot load, and
// jest caches it. Fill that module with the repo's stand-in before the tab bar loads so it sees the stand-in.
Object.assign(
  jest.requireMock('react-native-reanimated'),
  require('@/test-support/reanimatedMock').createReanimatedMock()
);
const { PillTabBar } = require('./PillTabBar') as typeof import('./PillTabBar');

/** How many times each page was made, so a tab that is rebuilt on every visit shows. */
const mounts: Record<string, number> = {};
const page = (name: string) =>
  function Page() {
    useEffect(() => {
      mounts[name] = (mounts[name] ?? 0) + 1;
    }, []);
    return <RNText testID={`page-${name}`}>{name}</RNText>;
  };

describe('tab bar on the real router', () => {
  const tabs = {
    _layout: function Layout() {
      return (
        <Tabs tabBar={(props) => <PillTabBar {...props} />} screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="index" options={{ title: 'Home' }} />
          <Tabs.Screen name="transactions" options={{ title: 'Activity' }} />
          <Tabs.Screen name="you" options={{ title: 'You' }} />
          <Tabs.Screen name="add" options={{ title: 'Add' }} />
          <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
          <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
        </Tabs>
      );
    },
    index: page('home'),
    transactions: page('activity'),
    you: page('you'),
    add: page('add'),
    plan: page('plan'),
    reports: page('reports'),
  };

  it('switches tabs when a tab is pressed, without remounting the ones already visited', async () => {
    for (const name of Object.keys(mounts)) delete mounts[name];
    const view = await renderRouter(tabs, { initialUrl: '/' });
    expect(view.getPathname()).toBe('/');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('You'));
    });
    expect(view.getPathname()).toBe('/you');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Activity'));
    });
    expect(view.getPathname()).toBe('/transactions');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Home'));
    });
    expect(view.getPathname()).toBe('/');
    expect(mounts).toEqual({ home: 1, you: 1, activity: 1 });
  });

  it('keeps the current tab when its own tab is pressed again', async () => {
    const view = await renderRouter(tabs, { initialUrl: '/you' });
    await act(async () => {
      fireEvent.press(screen.getByLabelText('You'));
    });
    expect(view.getPathname()).toBe('/you');
  });

  it('has no tab for Plan or Reports, which open from You and keep it lit', async () => {
    const view = await renderRouter(tabs, { initialUrl: '/' });
    expect(screen.queryByLabelText('Plan')).toBeNull();
    expect(screen.queryByLabelText('Reports')).toBeNull();
    await act(async () => {
      router.push('/plan');
    });
    expect(view.getPathname()).toBe('/plan');
    expect(screen.getByLabelText('You').props.accessibilityState.selected).toBe(true);
  });
});

describe('discard guard on the real router', () => {
  function Form() {
    const { leave } = useDiscardGuard(true);
    return (
      <View>
        <RNText testID="form">form</RNText>
        <Pressable testID="leave-now" onPress={() => leave(() => router.back())}>
          <RNText>Leave</RNText>
        </Pressable>
      </View>
    );
  }
  const stack = {
    _layout: () => <Stack screenOptions={{ headerShown: false }} />,
    index: page('start'),
    form: Form,
  };

  it('asks before the screen is left and lets Discard continue the blocked navigation', async () => {
    const alert = showAlert as jest.Mock;
    const view = await renderRouter(stack, { initialUrl: '/' });
    await act(async () => {
      router.push('/form');
    });
    expect(view.getPathname()).toBe('/form');

    await act(async () => {
      router.back();
    });
    // Still on the form, and the dialog was offered.
    expect(view.getPathname()).toBe('/form');
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('Discard this entry?');

    // Keep editing does nothing.
    const keep = buttons.find((b: { text: string }) => b.text === 'Keep editing');
    await act(async () => keep.onPress?.());
    expect(view.getPathname()).toBe('/form');

    // Discard lifts the guard and the original back action goes through.
    const discard = buttons.find((b: { text: string }) => b.text === 'Discard');
    await act(async () => {
      discard.onPress();
    });
    expect(view.getPathname()).toBe('/');
  });
});
