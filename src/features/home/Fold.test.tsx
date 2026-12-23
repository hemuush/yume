import { Text, StyleSheet, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Fold } from './Fold';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
let mockReduce = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));

function show(open: boolean) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <Fold open={open}>
        <Text>Row</Text>
      </Fold>
    );
  });
  // The stand-in reads an animated style only as it is drawn.
  act(() =>
    tree.update(
      <Fold open={open}>
        <Text>Again</Text>
      </Fold>
    )
  );
  const style = StyleSheet.flatten(tree.root.findAllByType(View)[0].props.style);
  act(() => tree.unmount());
  return style;
}

it('unfolds flat when open and folds away under its top edge when closed', () => {
  mockReduce = false;
  expect(show(true)).toMatchObject({ opacity: 1, transform: [{ perspective: 560 }, { rotateX: '0deg' }] });
  expect(show(false)).toMatchObject({ opacity: 0, transform: [{ perspective: 560 }, { rotateX: '-86deg' }] });
});

it('never tips a row with reduced motion', () => {
  mockReduce = true;
  expect(show(false)).toMatchObject({ opacity: 1, transform: [{ perspective: 560 }, { rotateX: '0deg' }] });
});
