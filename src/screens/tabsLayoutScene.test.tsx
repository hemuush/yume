/** The tab navigator paints its own scene colour, so a cross-fade never shows the navigator's light default. */
import { act, create } from 'react-test-renderer';
import type { Animated } from 'react-native';
import { DURATIONS } from '@/lib/motionTimings';

let mockOptions: {
  animation?: string;
  sceneStyle?: { backgroundColor?: string };
  transitionSpec?: { config: { duration: number } };
  sceneStyleInterpolator?: (props: { current: { progress: Animated.Value } }) => unknown;
} = {};
let mockReduceMotion = false;
jest.mock('expo-router', () => {
  function Tabs({ screenOptions }: { screenOptions: typeof mockOptions }) {
    mockOptions = screenOptions;
    return null;
  }
  Tabs.Screen = function Screen() {
    return null;
  };
  return { Tabs, usePathname: () => '/' };
});
jest.mock('@/components/PillTabBar', () => ({ PillTabBar: () => null }));
jest.mock('@/features/home/RepeatEntrySheet', () => ({ RepeatEntrySheet: () => null }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));

import TabsLayout from '../../app/(tabs)/_layout';
import { applyScheme } from '@/theme/scheme';
import { PALETTES } from '@/theme/palette';

afterEach(() => applyScheme('light'));

it.each([false, true])('respects the reduced-motion setting (%s)', (reduceMotion) => {
  mockReduceMotion = reduceMotion;
  let tree!: ReturnType<typeof create>;
  try {
    act(() => {
      tree = create(<TabsLayout />);
    });
    expect(mockOptions.animation).toBe(reduceMotion ? 'none' : 'fade');
    if (reduceMotion) {
      expect(mockOptions.transitionSpec).toBeUndefined();
      expect(mockOptions.sceneStyleInterpolator).toBeUndefined();
    } else {
      expect(mockOptions.transitionSpec?.config.duration).toBe(DURATIONS.tabSwitch);
      const interpolate = jest.fn(() => 'opacity');
      const progress = { interpolate } as unknown as Animated.Value;
      expect(mockOptions.sceneStyleInterpolator?.({ current: { progress } })).toEqual({
        sceneStyle: { opacity: 'opacity' },
      });
      expect(interpolate).toHaveBeenCalledWith({
        inputRange: [-1, 0, 1],
        outputRange: [0.24, 1, 0.24],
        extrapolate: 'clamp',
      });
    }
  } finally {
    mockReduceMotion = false;
    if (tree) act(() => tree.unmount());
  }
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
