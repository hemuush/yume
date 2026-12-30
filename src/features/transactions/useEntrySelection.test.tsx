/** Activity's Select: only entries the list still shows count as picked. */
import { act } from 'react-test-renderer';
import { renderHook } from '@/test-support/renderHook';
import type { Transaction } from '@/types';

jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

import { useEntrySelection } from './useEntrySelection';

const tx = (id: string) => ({ id }) as Transaction;
const day = (...ids: string[]) => ({ items: ids.map(tx) });
type Days = { items: Transaction[] }[];

it('ticks, ticks all, and drops what a filter took off the list', () => {
  const both = [day('a', 'b'), day('c')];
  const view = renderHook((days: Days) => useEntrySelection(days), { initialProps: both });
  const selection = new Proxy({} as ReturnType<typeof useEntrySelection>, {
    get: (_, key) => view.result.current[key as keyof ReturnType<typeof useEntrySelection>],
  });
  expect(selection.on).toBe(false);
  expect(selection.ticked).toBeUndefined();
  act(() => selection.start());
  act(() => selection.toggle(tx('a')));
  act(() => selection.toggle(tx('c')));
  expect(selection.ids).toEqual(['a', 'c']);
  view.rerender([both[0]]);
  expect(selection.ids).toEqual(['a']);
  act(() => selection.toggleAll());
  expect(selection.ids).toEqual(['a', 'b']);
  expect(selection.allTicked).toBe(true);
  act(() => selection.toggleAll());
  expect(selection.ids).toEqual([]);
  act(() => selection.stop());
  expect(selection.on).toBe(false);
  view.unmount();
});
