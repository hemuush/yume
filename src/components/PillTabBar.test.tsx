import { Keyboard, StyleSheet, Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { PillTabBar } from './PillTabBar';
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/uiScale', () => ({ ...jest.requireActual('@/lib/uiScale'), useUiScale: () => 1 }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('./icons/TabIcons', () => ({
  HomeIcon: () => null,
  ActivityIcon: () => null,
  PlanIcon: () => null,
  ReportsIcon: () => null,
}));
function render(index: number) {
  const emitter = { emit: jest.fn((_event: unknown) => ({ defaultPrevented: false })) };
  const navigateToTab = jest.fn();
  const add = jest.fn(),
    repeat = jest.fn();
  const routes = ['index', 'transactions', 'add', 'plan', 'reports'].map((name) => ({ key: name, name }));
  const descriptors = Object.fromEntries(
    routes.map((r) => [
      r.key,
      {
        options: {
          title: { index: 'Home', transactions: 'Activity', add: 'Add', plan: 'Plan', reports: 'Reports' }[
            r.name
          ],
        },
      },
    ])
  );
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
          onAdd: add,
          onAddLongPress: repeat,
        } as unknown as React.ComponentProps<typeof PillTabBar>)}
      />
    );
  });
  return { tree, emitter, navigateToTab, add, repeat };
}
it('shows Home Add and preserves repeat entry on long press', () => {
  const { tree, repeat, emitter, navigateToTab, add } = render(0);
  const addButton = tree.root.findAll(
    (n) => n.props.accessibilityLabel === 'Add a transaction' && n.props.onPress
  )[0];
  expect(addButton).toBeDefined();
  act(() => addButton.props.onPress());
  expect(add).toHaveBeenCalledTimes(1);
  const home = tree.root.findAll((n) => n.props.accessibilityLabel === 'Home' && n.props.onLongPress)[0];
  act(() => home.props.onLongPress());
  expect(repeat).toHaveBeenCalledTimes(1);
  const plan = tree.root.findAll((n) => n.props.accessibilityLabel === 'Plan' && n.props.onPress)[0];
  act(() => plan.props.onPress());
  expect(emitter.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'plan', canPreventDefault: true });
  expect(navigateToTab).toHaveBeenCalledWith('plan');
  act(() => tree.unmount());
});
it('does not navigate when a tab press is prevented or the tab is already focused', () => {
  const { tree, emitter, navigateToTab } = render(0);
  emitter.emit.mockReturnValueOnce({ defaultPrevented: true });
  const pressOf = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0];
  act(() => pressOf('Plan').props.onPress());
  expect(navigateToTab).not.toHaveBeenCalled();
  act(() => pressOf('Home').props.onPress());
  expect(navigateToTab).not.toHaveBeenCalled();
  act(() => tree.unmount());
});
it('forwards a long press on another tab to the navigator', () => {
  const { tree, emitter } = render(0);
  const plan = tree.root.findAll((n) => n.props.accessibilityLabel === 'Plan' && n.props.onLongPress)[0];
  act(() => plan.props.onLongPress());
  expect(emitter.emit).toHaveBeenCalledWith({ type: 'tabLongPress', target: 'plan' });
  act(() => tree.unmount());
});
it('retains Add on other screens', () => {
  const { tree, add } = render(3);
  act(() =>
    tree.root
      .findAll((n) => n.props.accessibilityLabel === 'Add a transaction' && n.props.onPress)[0]
      .props.onPress()
  );
  expect(add).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('restores the selected tab when the keyboard closes', () => {
  const observed = new Map<string, () => void>();
  const subscription = jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
    observed.set(event, () => listener({} as Parameters<typeof listener>[0]));
    return { remove: () => observed.delete(event) } as ReturnType<typeof Keyboard.addListener>;
  });
  const { tree } = render(3);
  try {
    const tabs = () => tree.root.findAllByProps({ accessibilityRole: 'tablist' });
    expect(tabs()).not.toHaveLength(0);
    act(() => observed.get('keyboardDidShow')?.());
    expect(tabs()).toHaveLength(0);
    act(() => observed.get('keyboardDidHide')?.());
    expect(
      tree.root.findAll(
        (node) => node.props.accessibilityLabel === 'Plan' && node.props.accessibilityState?.selected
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
  act(() => row.props.onLayout({ nativeEvent: { layout: { width: 320, height: 48, x: 0, y: 0 } } }));
  const has = (label: string) => tree.root.findAllByProps({ testID: `tab-fill-${label}` }).length > 0;
  const offset = () =>
    StyleSheet.flatten(tree.root.findAllByProps({ testID: 'tab-fill-Activity' })[0].props.style).transform;
  expect(has('Activity')).toBe(true);
  expect(has('Home')).toBe(false);
  expect(has('Plan')).toBe(false);
  expect(has('Reports')).toBe(false);
  expect(offset()).toEqual([{ translateX: 80 }]);
  act(() => row.props.onLayout({ nativeEvent: { layout: { width: 400, height: 48, x: 0, y: 0 } } }));
  expect(offset()).toEqual([{ translateX: 100 }]);
  act(() => tree.unmount());
});

it('shows every destination label at normal text size on each tab', () => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, scale: 1, fontScale: 1 });
  try {
    for (const index of [0, 1, 3, 4]) {
      const { tree } = render(index);
      expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toEqual([
        'Home',
        'Activity',
        'Plan',
        'Reports',
      ]);
      act(() => tree.unmount());
    }
  } finally {
    dimensions.mockRestore();
  }
});
