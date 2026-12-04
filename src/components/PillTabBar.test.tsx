import { Keyboard, StyleSheet, Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { PillTabBar } from './PillTabBar';
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/uiScale', () => ({ ...jest.requireActual('@/lib/uiScale'), useUiScale: () => 1 }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('./icons/TabIcons', () => ({
  HomeIcon: () => null,
  ActivityIcon: () => null,
  YouIcon: () => null,
}));

// The navigator's routes: three tabs, and Add, Plan and Reports, which are routes without a tab of their own.
const ROUTES = ['index', 'transactions', 'you', 'add', 'plan', 'reports'];
const TITLES: Record<string, string> = {
  index: 'Home',
  transactions: 'Activity',
  you: 'You',
  add: 'Add',
  plan: 'Plan',
  reports: 'Reports',
};
function render(index: number) {
  const emitter = { emit: jest.fn((_event: unknown) => ({ defaultPrevented: false })) };
  const navigateToTab = jest.fn();
  const routes = ROUTES.map((name) => ({ key: name, name }));
  const descriptors = Object.fromEntries(routes.map((r) => [r.key, { options: { title: TITLES[r.name] } }]));
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <PillTabBar
        {...({
          state: { index, routes },
          emitter,
          navigateToTab,
          descriptors,
          insets: { top: 0, bottom: 0, left: 0, right: 0 },
        } as unknown as React.ComponentProps<typeof PillTabBar>)}
      />
    );
  });
  return { tree, emitter, navigateToTab };
}
const pressOf = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0];

it('has three tabs and no Add button: adding an entry starts from Home', () => {
  const { tree, emitter, navigateToTab } = render(0);
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Add a transaction')).toHaveLength(0);
  act(() => pressOf(tree, 'You').props.onPress());
  expect(emitter.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'you', canPreventDefault: true });
  expect(navigateToTab).toHaveBeenCalledWith('you');
  act(() => tree.unmount());
});

it('does not navigate when a tab press is prevented or the tab is already focused', () => {
  const { tree, emitter, navigateToTab } = render(0);
  emitter.emit.mockReturnValueOnce({ defaultPrevented: true });
  act(() => pressOf(tree, 'You').props.onPress());
  expect(navigateToTab).not.toHaveBeenCalled();
  act(() => pressOf(tree, 'Home').props.onPress());
  expect(navigateToTab).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('forwards a long press on any tab to the navigator', () => {
  const { tree, emitter } = render(0);
  const you = tree.root.findAll((n) => n.props.accessibilityLabel === 'You' && n.props.onLongPress)[0];
  act(() => you.props.onLongPress());
  expect(emitter.emit).toHaveBeenCalledWith({ type: 'tabLongPress', target: 'you' });
  act(() => tree.unmount());
});

it('keeps You selected on Plan and on Reports, which are reached from it', () => {
  for (const index of [4, 5]) {
    const { tree } = render(index);
    const selected = tree.root.findAll(
      (n) => n.props.accessibilityRole === 'tab' && n.props.accessibilityState?.selected
    );
    expect([...new Set(selected.map((n) => n.props.accessibilityLabel))]).toEqual(['You']);
    act(() => tree.unmount());
  }
});

it('restores the selected tab when the keyboard closes', () => {
  const observed = new Map<string, () => void>();
  const subscription = jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
    observed.set(event, () => listener({} as Parameters<typeof listener>[0]));
    return { remove: () => observed.delete(event) } as ReturnType<typeof Keyboard.addListener>;
  });
  const { tree } = render(2);
  try {
    const tabs = () => tree.root.findAllByProps({ accessibilityRole: 'tablist' });
    expect(tabs()).not.toHaveLength(0);
    act(() => observed.get('keyboardDidShow')?.());
    expect(tabs()).toHaveLength(0);
    act(() => observed.get('keyboardDidHide')?.());
    expect(
      tree.root.findAll(
        (node) => node.props.accessibilityLabel === 'You' && node.props.accessibilityState?.selected
      ).length
    ).toBeGreaterThan(0);
    expect(tabs()).not.toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    subscription.mockRestore();
  }
});

it('draws one gliding fill, labelled for the chosen tab only', () => {
  const { tree } = render(1);
  const row = tree.root.findAll((n) => typeof n.props.onLayout === 'function')[0];
  act(() => row.props.onLayout({ nativeEvent: { layout: { width: 300, height: 48, x: 0, y: 0 } } }));
  const has = (label: string) => tree.root.findAllByProps({ testID: `tab-fill-${label}` }).length > 0;
  const offset = () =>
    StyleSheet.flatten(tree.root.findAllByProps({ testID: 'tab-fill-Activity' })[0].props.style).transform;
  expect(has('Activity')).toBe(true);
  expect(has('Home')).toBe(false);
  expect(has('You')).toBe(false);
  expect(offset()).toEqual([{ translateX: 100 }]);
  act(() => row.props.onLayout({ nativeEvent: { layout: { width: 360, height: 48, x: 0, y: 0 } } }));
  expect(offset()).toEqual([{ translateX: 120 }]);
  act(() => tree.unmount());
});

it('shows every destination label at normal text size on each tab', () => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, scale: 1, fontScale: 1 });
  try {
    for (const index of [0, 1, 2, 4, 5]) {
      const { tree } = render(index);
      expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toEqual([
        'Home',
        'Activity',
        'You',
      ]);
      act(() => tree.unmount());
    }
  } finally {
    dimensions.mockRestore();
  }
});
