import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, StyleSheet, Text } from 'react-native';
import { DraggableLine } from './DraggableLine';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

/**
 * A row that had made room for another, then was lifted, stayed where it was on a phone: its transform was swapped
 * for a second value while the native side still drove the first. One value for the row's whole life rules that out.
 */
it('follows the finger with the same value it made room with', () => {
  const onMove = jest.fn();
  const row = (shift: number, lifted: boolean) => (
    <DraggableLine
      shift={shift}
      lifted={lifted}
      onHeight={jest.fn()}
      onMove={onMove}
      onEnd={jest.fn()}
      onCancel={jest.fn()}
    >
      <Text>Metro</Text>
    </DraggableLine>
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(row(48, false));
  });
  const moved = () =>
    StyleSheet.flatten(tree.root.findByType(Animated.View).props.style).transform[0].translateY;
  const value = moved();
  act(() => tree.update(row(0, false)));
  act(() => tree.update(row(0, true)));
  const view = tree.root.findByType(Animated.View);
  const finger = (pageY: number) => ({
    nativeEvent: { identifier: 1, pageY, touches: [{ identifier: 1, pageY }] },
  });
  act(() => {
    view.props.onTouchStart(finger(300));
    view.props.onTouchMove(finger(360));
  });
  expect(onMove).toHaveBeenCalledWith(60);
  expect(moved()).toBe(value);
  act(() => tree.unmount());
});
