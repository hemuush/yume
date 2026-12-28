/** Small promises of the shared pieces: what is read out, and what still fits. */
import { StyleSheet } from 'react-native';
import * as Native from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  initialWindowMetrics: { insets: { top: 40, bottom: 30, left: 0, right: 0 } },
}));

import { AddButton } from './AddButton';
import { AppErrorScreen } from './AppErrorScreen';
import { LimitMeter } from './LimitMeter';
import { CardRowsSkeleton } from './ListSkeleton';

const mount = (element: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(element);
  });
  return tree;
};
const styleOf = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) as any;

it('reads the add button without its plus, and by its own name where it has one', () => {
  const label = (tree: ReactTestRenderer) =>
    tree.root.find((n) => n.props.accessibilityRole === 'button').props.accessibilityLabel;
  expect(label(mount(<AddButton onPress={jest.fn()} />))).toBe('Add');
  expect(label(mount(<AddButton onPress={jest.fn()} accessibilityLabel="Add a loan" />))).toBe('Add a loan');
});

it.each([5, 6, 8])('centres the pace dot on a bar %i tall', (height) => {
  const tree = mount(<LimitMeter pct={40} marker={50} tone="ok" height={height} />);
  const dot = tree.root.findAll((n) => n.type === Native.View && styleOf(n)?.left === '50%')[0];
  const { top, height: size } = styleOf(dot);
  expect(top + size / 2).toBe(height / 2);
});

it('says a list is loading, and keeps a row’s bar inside its column', () => {
  const tree = mount(<CardRowsSkeleton rows={2} subtitle meter />);
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Loading').length).toBeGreaterThan(0);
  const bars = tree.root.findAll((n) => n.type === Native.View && styleOf(n)?.width === 200);
  expect(bars).toHaveLength(2);
  bars.forEach((bar) => expect(styleOf(bar).maxWidth).toBe('100%'));
});

it('keeps a long error clear of the status and navigation bars', () => {
  const tree = mount(<AppErrorScreen title="Something went wrong" detail="boom" onRetry={jest.fn()} />);
  const page = StyleSheet.flatten(tree.root.findByType(Native.ScrollView).props.contentContainerStyle);
  expect(page.paddingTop).toBe(64);
  expect(page.paddingBottom).toBe(54);
});
