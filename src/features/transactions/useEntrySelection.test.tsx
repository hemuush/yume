/** Activity's Select: only entries the list still shows count as picked. */
import { act, create } from 'react-test-renderer';
import type { Transaction } from '@/types';

jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

import { useEntrySelection } from './useEntrySelection';

const tx = (id: string) => ({ id }) as Transaction;
const day = (...ids: string[]) => ({ items: ids.map(tx) });
let selection!: ReturnType<typeof useEntrySelection>;
function Host({ days }: { days: { items: Transaction[] }[] }) {
  selection = useEntrySelection(days);
  return null;
}

it('ticks, ticks all, and drops what a filter took off the list', () => {
  const both = [day('a', 'b'), day('c')];
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Host days={both} />);
  });
  expect(selection.on).toBe(false);
  expect(selection.ticked).toBeUndefined();
  act(() => selection.start());
  act(() => selection.toggle(tx('a')));
  act(() => selection.toggle(tx('c')));
  expect(selection.ids).toEqual(['a', 'c']);
  act(() => tree.update(<Host days={[both[0]]} />));
  expect(selection.ids).toEqual(['a']);
  act(() => selection.toggleAll());
  expect(selection.ids).toEqual(['a', 'b']);
  expect(selection.allTicked).toBe(true);
  act(() => selection.toggleAll());
  expect(selection.ids).toEqual([]);
  act(() => selection.stop());
  expect(selection.on).toBe(false);
  act(() => tree.unmount());
});
