/** Tab selection keeps the opaque scenes mounted and immediately visible. */
import { act, create } from 'react-test-renderer';
import { useEffect, type ReactNode } from 'react';
import { Animated, Text } from 'react-native';

let mockOptions: {
  animation?: string;
  sceneStyle?: { backgroundColor?: string };
} = {};
let mockPath = '/';
let mockMounts = 0;
type MockScreenOptions = {
  animation?: string;
  transitionSpec?: unknown;
  sceneStyleInterpolator?: (props: { current: { progress: Animated.Value } }) => {
    sceneStyle: { opacity?: unknown; transform?: unknown };
  };
};
let mockScreens: Record<string, MockScreenOptions> = {};
function mockKeep(options: typeof mockOptions) {
  mockOptions = options;
}
let mockReduceMotion = false;

function MockPage({ name }: { name: string }) {
  useEffect(() => {
    mockMounts += 1;
  }, []);
  return <Text>{name}</Text>;
}

jest.mock('expo-router', () => {
  const { View } = require('react-native');
  function Tabs({
    children,
    screenOptions,
    screenLayout,
  }: {
    children: ReactNode;
    screenOptions: typeof mockOptions;
    screenLayout: (props: { route: { name: string }; children: ReactNode }) => ReactNode;
  }) {
    mockKeep(screenOptions);
    return (
      <>
        {children}
        {['index', 'transactions', 'add'].map((name) => (
          <View key={name} testID={name}>
            {screenLayout({ route: { name }, children: <MockPage name={name} /> })}
          </View>
        ))}
      </>
    );
  }
  Tabs.Screen = function Screen({ name, options }: { name: string; options: MockScreenOptions }) {
    mockScreens[name] = options;
    return null;
  };
  return {
    Tabs,
    usePathname: () => mockPath,
    router: { prefetch: jest.fn() },
    // The tabs as the first thing in the stack.
    useNavigation: () => ({ getState: () => ({ routes: [{ key: 'tabs' }] }) }),
    useRoute: () => ({ key: 'tabs' }),
  };
});
jest.mock('@/lib/runWhenIdle', () => ({ runWhenIdle: jest.fn() }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
jest.mock('@/components/SolidFade', () => ({
  SolidFade: () => null,
}));
jest.mock('@/features/home/RepeatEntrySheet', () => ({ RepeatEntrySheet: () => null }));

import { SolidFade } from '@/components/SolidFade';
import TabsLayout from '../../app/(tabs)/_layout';
import { applyScheme } from '@/theme/scheme';
import { PALETTES } from '@/theme/palette';

afterEach(() => {
  mockPath = '/';
  mockMounts = 0;
  mockScreens = {};
  mockReduceMotion = false;
  applyScheme('light');
});

it('moves between the tabs without covering or remounting the scenes', () => {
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
  go('/add-transaction');
  go('/transactions');
  go('/profile');
  go('/');
  expect(tree.root.findAllByType(SolidFade)).toHaveLength(0);
  expect(mockMounts).toBe(3);
  act(() => tree.unmount());
});

it('opens Activity with the fade up every pushed screen has, over a Home that stays put', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<TabsLayout />);
  });
  const progress = new Animated.Value(1);
  const activity = mockScreens.transactions.sceneStyleInterpolator!({ current: { progress } }).sceneStyle;
  expect(activity.opacity).toBeDefined();
  expect(activity.transform).toBeDefined();
  // Home has the same timing, so it is still drawn while Activity arrives, and no movement of its own.
  expect(mockScreens.index.transitionSpec).toBe(mockScreens.transactions.transitionSpec);
  expect(mockScreens.index.sceneStyleInterpolator!({ current: { progress } }).sceneStyle).toEqual({});
  // Both must drop the shared `animation: 'none'`, or the navigator skips the timing.
  expect('animation' in mockScreens.index && mockScreens.index.animation).toBeUndefined();
  expect('animation' in mockScreens.transactions && mockScreens.transactions.animation).toBeUndefined();
  act(() => tree.unmount());
});

it('opens Activity at once when the phone asks for reduced motion', () => {
  mockReduceMotion = true;
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<TabsLayout />);
  });
  expect(mockScreens.transactions.transitionSpec).toBeUndefined();
  expect(mockScreens.index.transitionSpec).toBeUndefined();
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
