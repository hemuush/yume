import { act, create } from 'react-test-renderer';
import type { Transaction } from '@/types';
import { laneKey, type LaneLine } from './transactions.helpers';
import { useDayReorder } from './useDayReorder';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), warn: jest.fn(), confirm: jest.fn() } }));

const DATE = '2026-12-24';
const tx = (id: string, type: Transaction['type'] = 'expense') => ({ id, type }) as Transaction;
const single = (id: string): LaneLine => ({ kind: 'single', tx: tx(id) });

type Args = Parameters<typeof useDayReorder>[0];

function setup(ids: string[], extra: Partial<Args> = {}) {
  let api!: ReturnType<typeof useDayReorder>;
  const items = ids.map((id) => tx(id));
  const args: Args = {
    items,
    date: DATE,
    lines: ids.map(single),
    transfers: [],
    onReorder: jest.fn().mockResolvedValue(undefined),
    onDragActive: jest.fn(),
    ...extra,
  };
  function Probe(props: Args) {
    api = useDayReorder(props);
    return null;
  }
  let root!: ReturnType<typeof create>;
  act(() => {
    root = create(<Probe {...args} />);
  });
  return {
    args,
    api: () => api,
    order: () => api.shown.map(laneKey),
    update: (next: Partial<Args>) => act(() => root.update(<Probe {...args} {...next} />)),
    drag: async (from: number, dy: number) => {
      act(() => api.reorderProps(from).onLongPress!());
      act(() => api.moveTo(dy));
      await act(async () => api.drop());
    },
    unmount: () => act(() => root.unmount()),
  };
}

afterEach(() => jest.useRealTimers());

beforeEach(() => jest.useFakeTimers());

describe('useDayReorder at the edges', () => {
  it('offers nothing to lift on a day with one line', () => {
    const day = setup(['a']);
    expect(day.api().reorderProps(0)).toEqual({});
    day.unmount();
  });

  it('keeps a row dragged far past either end inside its own day', async () => {
    const down = setup(['a', 'b', 'c']);
    await down.drag(0, 5000);
    expect(down.args.onReorder).toHaveBeenCalledWith(DATE, ['b', 'c', 'a']);
    down.unmount();
    const up = setup(['a', 'b', 'c']);
    await up.drag(2, -5000);
    expect(up.args.onReorder).toHaveBeenCalledWith(DATE, ['c', 'a', 'b']);
    up.unmount();
  });

  it('saves nothing when the first row is pushed up or the last down', async () => {
    const day = setup(['a', 'b', 'c']);
    await day.drag(0, -500);
    await day.drag(2, 500);
    expect(day.args.onReorder).not.toHaveBeenCalled();
    day.unmount();
  });

  it('saves transfers after the moved lines', async () => {
    const day = setup(['a', 'b'], { transfers: [tx('move', 'transfer')] });
    await day.drag(1, -500);
    expect(day.args.onReorder).toHaveBeenCalledWith(DATE, ['b', 'a', 'move']);
    day.unmount();
  });

  it('lets go and unlocks the list when the entries change mid-drag', () => {
    const day = setup(['a', 'b', 'c']);
    act(() => day.api().reorderProps(0).onLongPress!());
    day.update({ items: [...day.args.items] });
    expect(day.api().liftedIndex).toBeNull();
    expect(day.args.onDragActive).toHaveBeenLastCalledWith(false);
    act(() => day.api().drop());
    expect(day.args.onReorder).not.toHaveBeenCalled();
    day.unmount();
  });

  it('lets go when a filter or search turns ordering off mid-drag', () => {
    const day = setup(['a', 'b']);
    act(() => day.api().reorderProps(0).onLongPress!());
    day.update({ onReorder: undefined });
    expect(day.api().liftedIndex).toBeNull();
    expect(day.args.onDragActive).toHaveBeenLastCalledWith(false);
    day.unmount();
  });

  it('puts the old order back when saving fails', async () => {
    const day = setup(['a', 'b'], { onReorder: jest.fn().mockRejectedValue(new Error('disk full')) });
    await day.drag(0, 500);
    expect(day.args.onReorder).toHaveBeenCalledWith(DATE, ['b', 'a']);
    expect(day.order()).toEqual(['a', 'b']);
    day.unmount();
  });
});
