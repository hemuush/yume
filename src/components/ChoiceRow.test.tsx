import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { I18nManager, StyleSheet } from 'react-native';
import { ChoiceRow } from './ChoiceRow';
import { haptics } from '@/lib/haptics';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));

it('moves one highlight between unequal widths, skips repeat taps and keeps wrapped choices local', () => {
  const change = jest.fn();
  const row = (value: string, wrap = false) => (
    <ChoiceRow
      label="Period"
      options={[
        { label: 'Week', value: 'week' },
        { label: 'Month', value: 'month' },
      ]}
      onChange={change}
      value={value}
      wrap={wrap}
    />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(row('week'));
  });
  const buttons = () =>
    tree.root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function', {
      deep: false,
    });
  const highlight = () => tree.root.findAllByProps({ pointerEvents: 'none' })[0];
  act(() => {
    buttons().forEach((node, i) =>
      node.props.onLayout({
        nativeEvent: { layout: { x: i ? 65 : 3, y: 3, width: i ? 72 : 60, height: 44 } },
      })
    );
  });
  expect(buttons()).toHaveLength(2);
  const first = highlight()!;
  expect(StyleSheet.flatten(first.props.style)).toMatchObject({ left: 3, width: 60 });
  act(() => {
    buttons()[0].props.onPress();
    buttons()[1].props.onPress();
  });
  expect(change.mock.calls).toEqual([['month']]);
  expect(haptics.tap).toHaveBeenCalledTimes(1);
  act(() => tree.update(row('month')));
  expect(highlight()).toBe(first);
  expect(StyleSheet.flatten(first.props.style)).toMatchObject({ left: 65, width: 72 });
  const resize = () =>
    act(() => {
      buttons()[1].props.onLayout({
        nativeEvent: { layout: { x: 85, y: 3, width: 92, height: 44 } },
      });
    });
  resize();
  const resized = highlight()!;
  expect(resized).not.toBe(first);
  expect(StyleSheet.flatten(resized.props.style)).toMatchObject({ left: 85, width: 92 });
  resize();
  expect(highlight()).toBe(resized);
  act(() => tree.update(row('month', true)));
  expect(highlight()).toBeUndefined();
  expect(buttons()[1].props.accessibilityState.checked).toBe(true);
  act(() => tree.unmount());
});

const twoWays = () => (
  <ChoiceRow
    label="Period"
    options={[
      { label: 'Week', value: 'week' },
      { label: 'Month', value: 'month' },
    ]}
    onChange={jest.fn()}
    value="week"
  />
);

it('places the rule from the right edge in a right-to-left language, where styles are mirrored', () => {
  const rtl = jest.replaceProperty(I18nManager, 'isRTL', true);
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(twoWays());
  });
  act(() => {
    tree.root
      .findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onLayout === 'function', {
        deep: false,
      })[0]
      .props.onLayout({ nativeEvent: { layout: { x: 65, y: 3, width: 60, height: 44 } } });
  });
  const style = StyleSheet.flatten(tree.root.findAllByProps({ pointerEvents: 'none' })[0].props.style);
  expect(style.right).toBe(65);
  expect(style.left).toBeUndefined();
  act(() => tree.unmount());
  rtl.restore();
});
