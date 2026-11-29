/** Each selected tab clears a cover over its opaque scene while its view stays mounted. */
import { act, create } from 'react-test-renderer';
import { useEffect, type ReactNode } from 'react';
import { Text } from 'react-native';
import { DURATIONS } from '@/lib/motionTimings';

let mockOptions: {
  animation?: string;
  sceneStyle?: { backgroundColor?: string };
} = {};
let mockReduceMotion = false;
let mockPath = '/';
let mockMounts = 0;

function MockPage({ name }: { name: string }) {
  useEffect(() => {
    mockMounts += 1;
  }, []);
  return <Text>{name}</Text>;
}

jest.mock('expo-router', () => {
  const { View } = require('react-native');
  function Tabs({
    screenOptions,
    screenLayout,
  }: {
    screenOptions: typeof mockOptions;
    screenLayout: (props: { route: { name: string }; children: ReactNode }) => ReactNode;
  }) {
    mockOptions = screenOptions;
    return ['index', 'transactions', 'plan', 'reports'].map((name) => (
      <View key={name} testID={name}>
        {screenLayout({ route: { name }, children: <MockPage name={name} /> })}
      </View>
    ));
  }
  Tabs.Screen = function Screen() {
    return null;
  };
  return { Tabs, usePathname: () => mockPath, router: { prefetch: jest.fn() } };
});
jest.mock('@/lib/runWhenIdle', () => ({ runWhenIdle: jest.fn() }));
jest.mock('@/components/SolidFade', () => ({
  SolidFade: () => null,
}));
jest.mock('@/components/PillTabBar', () => ({ PillTabBar: () => null }));
jest.mock('@/features/home/RepeatEntrySheet', () => ({ RepeatEntrySheet: () => null }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));

import { SolidFade } from '@/components/SolidFade';
import TabsLayout from '../../app/(tabs)/_layout';
import { applyScheme } from '@/theme/scheme';
import { PALETTES } from '@/theme/palette';

afterEach(() => {
  mockPath = '/';
  mockReduceMotion = false;
  mockMounts = 0;
  applyScheme('light');
});

it.each([false, true])('uses a single incoming reveal and respects reduced motion (%s)', (reduceMotion) => {
  mockReduceMotion = reduceMotion;
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<TabsLayout />);
  });
  expect(mockOptions.animation).toBe('none');
  expect(tree.root.findAllByType(SolidFade)).toHaveLength(0);
  const go = (path: string) => {
    mockPath = path;
    act(() => tree.update(<TabsLayout />));
  };
  go('/transactions');
  const firstReveal = tree.root.findByType(SolidFade);
  expect(firstReveal.props).toMatchObject({
    play: !reduceMotion,
    duration: DURATIONS.tabSwitch,
    coverOpacity: 0.65,
    pointerEvents: 'none',
  });
  go('/add-transaction');
  go('/transactions');
  expect(tree.root.findByType(SolidFade)).toBe(firstReveal);
  go('/plan');
  go('/reports');
  go('/');
  expect(tree.root.findAllByType(SolidFade)).toHaveLength(1);
  expect(tree.root.findAllByProps({ testID: 'index' })[0].findByType(SolidFade)).toBeDefined();
  expect(mockMounts).toBe(4);
  act(() => tree.unmount());
});

it.each(['light', 'dark'] as const)('paints the %s page colour behind the tabs', (scheme) => {
  applyScheme(scheme);
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<TabsLayout />);
  });
  expect(mockOptions.sceneStyle?.backgroundColor).toBe(PALETTES[scheme].background);
  act(() => tree.unmount());
});

it('follows a switch of mode while mounted', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<TabsLayout />);
  });
  act(() => {
    applyScheme('dark');
  });
  expect(mockOptions.sceneStyle?.backgroundColor).toBe(PALETTES.dark.background);
  act(() => tree.unmount());
});
