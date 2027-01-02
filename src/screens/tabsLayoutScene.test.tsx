/** Tab selection keeps the opaque scenes mounted and immediately visible. */
import { act, create } from 'react-test-renderer';
import { useEffect, type ReactNode } from 'react';
import { Text } from 'react-native';

let mockOptions: {
  animation?: string;
  sceneStyle?: { backgroundColor?: string };
} = {};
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
    return ['index', 'transactions', 'add'].map((name) => (
      <View key={name} testID={name}>
        {screenLayout({ route: { name }, children: <MockPage name={name} /> })}
      </View>
    ));
  }
  Tabs.Screen = function Screen() {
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
  applyScheme('light');
});

it('switches immediately without covering or remounting the tab scenes', () => {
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
