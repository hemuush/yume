/** Dragging a wish: rows sit 8px apart, so the lifted row and the ones making room travel over that space too. */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/db/wishlist', () => ({ orderWishes: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/features/transactions/DraggableLine', () => ({
  DraggableLine: (p: { children: unknown }) => p.children,
}));

import { DraggableLine } from '@/features/transactions/DraggableLine';
import { WishOrder } from './WishOrder';
import type { WishRow } from './wishlistData';

const wish = (id: string) => ({ id, name: id, priority: 'normal', status: 'idea' }) as unknown as WishRow;

it('makes room by a row and its gap, and lands where the row is dropped', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <WishOrder
        items={['a', 'b', 'c', 'd', 'e', 'f'].map(wish)}
        onDrag={jest.fn()}
        cancel={jest.fn()}
        saved={jest.fn()}
      />
    );
  });
  const lines = () => tree.root.findAllByType(DraggableLine);
  act(() => lines().forEach((line) => line.props.onHeight(60)));
  act(() => tree.root.findAll((n) => n.props.onLongPress)[0].props.onLongPress());
  // Four rows down is 4 × (60 + 8); a little past it is still nearest the fifth place, not the sixth.
  act(() => lines()[0].props.onMove(4 * 68 + 30));
  expect(lines().map((line) => line.props.shift)).toEqual([0, -68, -68, -68, -68, 0]);
  act(() => lines()[0].props.onEnd());
  const names = tree.root
    .findAll((n) => typeof n.type !== 'string' && /^Reorder /.test(n.props.accessibilityLabel ?? ''))
    .map((n) => n.props.accessibilityLabel.slice(8));
  expect([...new Set(names)]).toEqual(
    // Its priority and status are read out too: the label stands in for the row's text.
    ['b', 'c', 'd', 'e', 'a', 'f'].map((name) => `${name}, Normal priority · Someday`)
  );
  act(() => tree.unmount());
});
