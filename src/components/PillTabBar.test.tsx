import { Keyboard, Text, StyleSheet } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { PillTabBar } from './PillTabBar';
let mockVisible = false;
let mockHeight = 0;
const mockKeyboardHeight = { get: () => mockHeight };
jest.mock('react-native-keyboard-controller', () => ({
  useReanimatedKeyboardAnimation: () => ({ height: mockKeyboardHeight }),
  useKeyboardState: () => mockVisible,
}));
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
  const bar = (selected: number) => {
    const props = {
      state: { index: selected, routes },
      emitter,
      navigateToTab,
      descriptors,
      insets: { top: 0, bottom: 0, left: 0, right: 0 },
    } as unknown as React.ComponentProps<typeof PillTabBar>;
    return <PillTabBar {...props} />;
  };
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(bar(index));
  });
  const select = (next: number) => {
    act(() => tree.update(bar(next)));
  };
  return { tree, emitter, navigateToTab, select };
}
const pressOf = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0];

it('has three tabs and no Add button: adding an entry starts from Home', () => {
  const { tree, emitter, navigateToTab } = render(0);
  const tabs = tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab');
  expect(tabs.map((n) => n.props.accessibilityLabel)).toEqual(['Home', 'Activity', 'You']);
  const buttons = tree.root.findAll(
    (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button'
  );
  expect(buttons).toHaveLength(0);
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

it('starts the highlight before navigation and follows subsequent route changes', () => {
  const { tree, emitter, navigateToTab, select } = render(0);
  const target = tree.root.findAll((n) => n.props.index === 1 && n.props.label === 'Activity')[0].props
    .selection;
  emitter.emit.mockReturnValueOnce({ defaultPrevented: true });
  act(() => pressOf(tree, 'Activity').props.onPress());
  expect(target.get()).toBe(0);
  navigateToTab.mockImplementationOnce(() => expect(target.get()).toBe(1));
  act(() => pressOf(tree, 'Activity').props.onPress());
  expect(navigateToTab).toHaveBeenCalledTimes(1);
  select(1);
  select(2);
  expect(target.get()).toBe(2);
  act(() => tree.unmount());
});

it('forwards a long press on any tab to the navigator', () => {
  const { tree, emitter } = render(0);
  for (const label of ['Home', 'Activity', 'You']) act(() => pressOf(tree, label).props.onLongPress());
  expect(emitter.emit.mock.calls).toEqual(
    ['index', 'transactions', 'you'].map((target) => [{ type: 'tabLongPress', target }])
  );
  act(() => tree.unmount());
});

it('keeps You selected on the Plan redirect, which is reached from it', () => {
  for (const index of [4]) {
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

it('keeps the dock hidden during a rapid keyboard reopen and recovers a missing hide event', () => {
  jest.useFakeTimers();
  const { tree, select } = render(1);
  const tabs = () => tree.root.findAllByProps({ accessibilityRole: 'tablist' });
  const report = (visible: boolean, height: number) => {
    mockVisible = visible;
    mockHeight = height;
    select(1);
  };
  try {
    report(true, -300);
    report(false, 0);
    act(() => jest.advanceTimersByTime(100));
    report(true, -300);
    act(() => jest.advanceTimersByTime(700));
    expect(tabs()).toHaveLength(0);
    report(false, -180);
    act(() => jest.advanceTimersByTime(700));
    expect(tabs().length).toBeGreaterThan(0);
    report(true, -300);
    report(false, 0);
    act(() => jest.advanceTimersByTime(700));
    expect(tabs().length).toBeGreaterThan(0);
  } finally {
    act(() => tree.unmount());
    mockVisible = false;
    mockHeight = 0;
    jest.useRealTimers();
  }
});

it('fills the chosen tab only', () => {
  const { tree } = render(1);
  const has = (label: string) => tree.root.findAllByProps({ testID: `tab-fill-${label}` }).length > 0;
  expect(has('Activity')).toBe(true);
  expect(has('Home')).toBe(false);
  expect(has('You')).toBe(false);
  act(() => tree.unmount());
});

it('names only the chosen tab at normal text size', () => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, scale: 1, fontScale: 1 });
  try {
    // Reports is a route without a tab of its own, so no tab is named there.
    const chosen: Record<number, string[]> = { 0: ['Home'], 1: ['Activity'], 2: ['You'], 4: ['You'], 5: [] };
    for (const index of [0, 1, 2, 4, 5]) {
      const { tree } = render(index);
      const slots = tree.root.findAll(
        (n) =>
          typeof n.type === 'string' &&
          n.props.accessibilityElementsHidden &&
          n.props.importantForAccessibility === 'no-hide-descendants'
      );
      expect(slots).toHaveLength(3);
      expect(
        slots
          .filter((slot) => StyleSheet.flatten(slot.props.style).opacity > 0)
          .map((slot) => slot.findByType(Text).props.children)
      ).toEqual(chosen[index]);
      act(() => tree.unmount());
    }
  } finally {
    dimensions.mockRestore();
  }
});

it('keeps one highlight and equal tap targets through rapid tab changes', () => {
  const { tree, select } = render(0);
  const highlight = tree.root.findByProps({ testID: 'tab-fill-Home' });
  for (const [index, label] of [
    [2, 'You'],
    [1, 'Activity'],
    [0, 'Home'],
  ] as const) {
    select(index);
    expect(tree.root.findByProps({ testID: `tab-fill-${label}` })).toBe(highlight);
    for (const title of ['Home', 'Activity', 'You']) {
      expect(pressOf(tree, title).props.style.flex).toBe(1);
    }
  }
  act(() => tree.unmount());
});
