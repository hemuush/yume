/** The bar under a row or a figure: where its words stand, and what a screen reader is told of it. */
import { StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ProgressRule } from './ProgressRule';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const render = (props: Partial<React.ComponentProps<typeof ProgressRule>> = {}) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ProgressRule animKey="test" pct={33} style={{ marginLeft: 48 }} {...props} />);
  });
  return tree;
};
const left = (tree: ReactTestRenderer) =>
  StyleSheet.flatten(tree.root.findAllByType(View)[0].props.style).marginLeft;

it('is a bar alone, hidden from screen readers', () => {
  const tree = render();
  expect(tree.root.findAllByType(Text)).toHaveLength(0);
  expect(tree.root.findAllByType(View)[0].props.importantForAccessibility).toBe('no-hide-descendants');
  expect(left(tree)).toBe(48);
  act(() => tree.unmount());
});

it('says its share at its end, where the row it stands in already reads it out', () => {
  const tree = render({ end: '33% repaid' });
  const words = tree.root.findByType(Text);
  expect(words.props.children).toBe('33% repaid');
  expect(words.props.importantForAccessibility).toBe('no');
  expect(left(tree)).toBe(48);
  act(() => tree.unmount());
});
