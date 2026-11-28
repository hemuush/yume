/** A solid fade never rebuilds what is inside it when the caller's motion settings change later. */
import { useEffect } from 'react';
import { Text } from 'react-native';
import { create, act, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));

import { SolidFade } from './SolidFade';

let mounts = 0;
function Probe() {
  useEffect(() => {
    mounts += 1;
  }, []);
  return <Text>Month card</Text>;
}

it('keeps its children mounted when the entrance is disabled', () => {
  mounts = 0;
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <SolidFade>
        <Probe />
      </SolidFade>
    );
  });
  act(() =>
    tree.update(
      <SolidFade play={false}>
        <Probe />
      </SolidFade>
    )
  );
  expect(mounts).toBe(1);
  act(() => tree.unmount());
});
