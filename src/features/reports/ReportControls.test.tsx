jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { ExpenseLabelsButton, ComparisonNote } from './ReportControls';

jest.mock('@/components/ModalSheet', () => ({ ModalSheet: () => null }));

let tree: ReactTestRenderer;
afterEach(() => act(() => tree?.unmount()));

it('opens expense labels in one tap', () => {
  const onLabels = jest.fn();
  act(() => {
    tree = create(<ExpenseLabelsButton flow="expense" onLabels={onLabels} />);
  });
  act(() => tree.root.findByProps({ accessibilityLabel: 'Explore expense labels' }).props.onPress());
  expect(onLabels).toHaveBeenCalledTimes(1);
});
it('keeps expense labels out of the income view', () => {
  act(() => {
    tree = create(<ExpenseLabelsButton flow="income" onLabels={jest.fn()} />);
  });
  expect(tree.toJSON()).toBeNull();
});
it('gives the comparison note a 44 dp touch area though its row is drawn 36 tall', () => {
  const { StyleSheet } = require('react-native');
  let tree!: ReactTestRenderer;
  jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
  act(() => {
    tree = create(<ComparisonNote label="So far vs the whole month before" partial />);
  });
  const row = tree.root.find(
    (n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel?.includes('About comparisons')
  );
  const drawn = StyleSheet.flatten(
    typeof row.props.style === 'function' ? row.props.style({ pressed: false }) : row.props.style
  ).minHeight as number;
  const slop = row.props.hitSlop as { top: number; bottom: number };
  expect(drawn + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
  act(() => tree.unmount());
});
