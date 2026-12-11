/** Placeholders show as they are; loading transitions preserve mounted children. */
import { useEffect } from 'react';
import { Text } from 'react-native';
import { create, act } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

import { LoadFade } from './LoadFade';
import { SolidFade } from './SolidFade';

let mounts = 0;
function Probe({ label }: { label: string }) {
  useEffect(() => {
    mounts += 1;
  }, []);
  return <Text>{label}</Text>;
}

beforeEach(() => {
  mounts = 0;
});

it('does not animate the placeholders, and fades the content in with the shared content fade', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <LoadFade loaded={false}>
        <Probe label="bars" />
      </LoadFade>
    );
  });
  expect(tree.root.findByType(SolidFade).props.play).toBe(false);
  act(() =>
    tree.update(
      <LoadFade loaded>
        <Probe label="cards" />
      </LoadFade>
    )
  );
  expect(tree.root.findByType(SolidFade).props.play).toBe(true);
  expect(tree.root.findByType(Text).props.children).toBe('cards');
  act(() => tree.unmount());
});

it('keeps mounted content in place when loading starts or finishes', () => {
  let tree!: ReturnType<typeof create>;
  const render = (loaded: boolean, label: string) => (
    <LoadFade loaded={loaded}>
      <Probe label={label} />
    </LoadFade>
  );
  act(() => {
    tree = create(render(false, 'bars'));
  });
  expect(mounts).toBe(1);
  act(() => tree.update(render(true, 'cards')));
  expect(mounts).toBe(1);
  act(() => tree.update(render(false, 'refreshing')));
  act(() => tree.update(render(true, 'more cards')));
  expect(mounts).toBe(1);
  act(() => tree.unmount());
});
