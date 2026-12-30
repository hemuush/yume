/** Activity's own state, apart from the screen: the period, the filters and the picked day. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import type { Category } from '@/types';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

import { useActivityFilters } from './useActivityFilters';
import { useActivityPeriod } from './useActivityPeriod';
import { useDayPick } from './useDayPick';

let mounted: ReactTestRenderer[] = [];
function renderHook<P, R>(hook: (props: P) => R, props: P) {
  const result = { current: undefined as unknown as R };
  function Probe(p: { value: P }) {
    result.current = hook(p.value);
    return null;
  }
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Probe value={props} />);
  });
  mounted.push(tree);
  return { result, rerender: (next: P) => act(() => tree.update(<Probe value={next} />)) };
}
beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 22, 12) }));
afterEach(() => {
  act(() => mounted.forEach((tree) => tree.unmount()));
  mounted = [];
  jest.useRealTimers();
});

describe('the period', () => {
  const range = (p: ReturnType<typeof useActivityPeriod>) => [p.viewScope, p.fromDate, p.toDate, p.direction];

  it('steps weeks inside the month and stops at today', () => {
    const { result } = renderHook(useActivityPeriod, null);
    expect(range(result.current)).toEqual(['week', '2026-12-20', '2026-12-26', 0]);
    expect(result.current.atLast).toBe(true);
    act(() => result.current.stepBack());
    expect(range(result.current)).toEqual(['week', '2026-12-13', '2026-12-19', -1]);
    act(() => result.current.stepForward());
    act(() => result.current.stepForward());
    expect(range(result.current)).toEqual(['week', '2026-12-20', '2026-12-26', 1]);
  });

  it('reaches as far ahead as an entry is dated, and no further', () => {
    const { result } = renderHook((p: null) => useActivityPeriod(p, '2027-02-10'), null);
    expect(result.current.atLast).toBe(false);
    act(() => result.current.changeScope('month'));
    act(() => result.current.stepForward());
    act(() => result.current.stepForward());
    expect(range(result.current)).toEqual(['month', '2027-02-01', '2027-02-28', 1]);
    expect(result.current.atLast).toBe(true);
    act(() => result.current.stepForward());
    expect(result.current.fromDate).toBe('2027-02-01');
    act(() => result.current.pickMonth(2027, 0));
    expect(range(result.current)).toEqual(['month', '2027-01-01', '2027-01-31', 0]);
    act(() => result.current.changeScope('week'));
    expect(result.current.fromDate).toBe('2027-01-01');
    act(() => result.current.goToToday());
    expect(result.current.fromDate).toBe('2026-12-20');
  });

  it('steps back from a period to come once its last entry is gone, across a year end too', () => {
    const { result, rerender } = renderHook(
      (last: string | null) => useActivityPeriod(null, last),
      '2027-01-05' as string | null
    );
    act(() => result.current.stepForward());
    expect(range(result.current)).toEqual(['week', '2026-12-27', '2026-12-31', 1]);
    act(() => result.current.stepForward());
    expect(range(result.current)).toEqual(['week', '2027-01-01', '2027-01-02', 1]);
    act(() => result.current.stepForward());
    expect(range(result.current)).toEqual(['week', '2027-01-03', '2027-01-09', 1]);
    expect(result.current.atLast).toBe(true);
    rerender(null);
    expect(result.current.atLast).toBe(true);
    act(() => result.current.stepBack());
    expect(result.current.fromDate <= '2026-12-22').toBe(true);
  });

  it('opens on a linked month, and turning it to weeks lands on its first one', () => {
    const { result } = renderHook(useActivityPeriod, new Date(2026, 9, 1));
    expect(range(result.current)).toEqual(['month', '2026-10-01', '2026-10-31', 0]);
    act(() => result.current.changeScope('week'));
    expect(range(result.current)).toEqual(['week', '2026-10-01', '2026-10-03', 0]);
    act(() => result.current.goToToday());
    expect(result.current.fromDate).toBe('2026-12-20');
  });

  it('picks a month or a week without a direction', () => {
    const { result } = renderHook(useActivityPeriod, null);
    act(() => result.current.stepBack());
    act(() => result.current.pickMonth(2026, 10));
    expect(range(result.current)).toEqual(['month', '2026-11-01', '2026-11-30', 0]);
    act(() => result.current.pickWeek('2026-11-08'));
    expect(range(result.current)).toEqual(['week', '2026-11-08', '2026-11-14', 0]);
  });

  it('follows midnight only when the current period was on show', () => {
    const now = renderHook(useActivityPeriod, null).result;
    const past = renderHook(useActivityPeriod, new Date(2026, 9, 1)).result;
    jest.setSystemTime(new Date(2026, 11, 27, 1));
    let moved = [false, false];
    act(() => {
      moved = [now.current.syncDay(), past.current.syncDay()];
    });
    expect(moved).toEqual([true, false]);
    expect(now.current.fromDate).toBe('2026-12-27');
    expect(past.current.fromDate).toBe('2026-10-01');
    expect(past.current.today).toBe('2026-12-27');
  });
});

it('drops what a type cannot have, and clears', () => {
  const categories = new Map([
    ['food', { id: 'food', kind: 'expense' } as Category],
    ['pay', { id: 'pay', kind: 'income' } as Category],
  ]);
  const { result } = renderHook(() => useActivityFilters(), null);
  expect(result.current.none).toBe(true);
  act(() =>
    result.current.apply({
      type: 'all',
      categoryIds: ['food', 'pay'],
      accountIds: ['bank'],
      expenseLabel: 'trip',
    })
  );
  expect(result.current.count).toBe(4);
  act(() => result.current.changeType('income', categories));
  expect([result.current.categoryIds, result.current.label]).toEqual([['pay'], undefined]);
  act(() => result.current.changeType('transfer', categories));
  expect([result.current.categoryIds, result.current.accountIds]).toEqual([[], ['bank']]);
  act(() =>
    result.current.apply({ type: 'all', categoryIds: ['food'], accountIds: [], expenseLabel: 'trip' })
  );
  act(() => result.current.changeType('invest', categories));
  expect([result.current.categoryIds, result.current.label]).toEqual([[], undefined]);
  act(() => result.current.clear());
  expect(result.current.none).toBe(true);
});

describe('the picked day', () => {
  const props = {
    loadedPeriod: { fromDate: '2026-12-01', toDate: '2026-12-31', scope: 'month' as 'week' | 'month' },
    today: '2026-12-22',
    searching: false,
    days: [{ date: '2026-12-22' }, { date: '2026-12-09' }],
    periodKey: 'month:2026-12-01',
  };

  it('toggles, and steps no further than the period and today', () => {
    const { result } = renderHook(useDayPick, props);
    act(() => result.current.toggleDay('2026-12-22'));
    expect(result.current.selectedDay).toBe('2026-12-22');
    expect([result.current.canStepBack, result.current.canStepForward]).toEqual([true, false]);
    act(() => result.current.stepDay(1));
    expect(result.current.selectedDay).toBe('2026-12-22');
    act(() => result.current.stepDay(-1));
    expect(result.current.selectedDay).toBe('2026-12-21');
    act(() => result.current.toggleDay('2026-12-21'));
    expect(result.current.selectedDay).toBeNull();
  });

  it('lands a month bar on its first listed day, and refuses one with none', () => {
    const { result, rerender } = renderHook(useDayPick, props);
    let hit = true;
    act(() => {
      hit = result.current.pickBar('2026-12-13');
    });
    expect([hit, result.current.selectedDay]).toEqual([false, null]);
    act(() => {
      hit = result.current.pickBar('2026-12-06');
    });
    expect([hit, result.current.selectedDay]).toEqual([true, '2026-12-09']);
    expect(result.current.inSelectedBar('2026-12-12')).toBe(true);
    expect(result.current.inSelectedBar('2026-12-13')).toBe(false);
    // The bar goes with the period asked for; the day with the period loaded.
    rerender({ ...props, periodKey: 'week:2026-12-06' });
    expect([result.current.selectedBar, result.current.selectedDay]).toEqual([null, '2026-12-09']);
    rerender({
      ...props,
      loadedPeriod: { fromDate: '2026-12-06', toDate: '2026-12-12', scope: 'week' },
      periodKey: 'week:2026-12-06',
    });
    expect(result.current.selectedDay).toBeNull();
  });

  it('keeps a short first week to its own days', () => {
    const { result } = renderHook(useDayPick, {
      ...props,
      // 1 December 2026 is a Tuesday: its first week is 1–5, and the 6th is the next bar's.
      days: [{ date: '2026-12-06' }, { date: '2026-12-02' }],
    });
    act(() => {
      expect(result.current.pickBar('2026-12-01')).toBe(true);
    });
    expect(result.current.selectedDay).toBe('2026-12-02');
    expect(result.current.inSelectedBar('2026-12-05')).toBe(true);
    expect(result.current.inSelectedBar('2026-12-06')).toBe(false);
  });

  it('lands this week’s bar on a day up to today, never on an entry dated ahead', () => {
    const { result } = renderHook(useDayPick, {
      ...props,
      days: [{ date: '2026-12-25' }, { date: '2026-12-21' }],
    });
    act(() => {
      expect(result.current.pickBar('2026-12-20')).toBe(true);
    });
    expect(result.current.selectedDay).toBe('2026-12-21');
  });

  it('picks a day to come that has an entry dated ahead, and steps no further than the last of them', () => {
    const { result } = renderHook(useDayPick, {
      ...props,
      days: [{ date: '2027-01-02' }, { date: '2026-12-25' }, { date: '2026-12-21' }],
    });
    act(() => result.current.toggleDay('2026-12-25'));
    expect(result.current.selectedDay).toBe('2026-12-25');
    expect([result.current.canStepBack, result.current.canStepForward]).toEqual([true, false]);
    act(() => result.current.stepDay(-1));
    expect([result.current.selectedDay, result.current.canStepForward]).toEqual(['2026-12-24', true]);
    act(() => result.current.toggleDay('2027-01-02'));
    expect(result.current.selectedDay).toBeNull();
  });

  it('works in a month still to come', () => {
    const { result } = renderHook(useDayPick, {
      ...props,
      loadedPeriod: { fromDate: '2027-01-01', toDate: '2027-01-31', scope: 'month' as const },
      days: [{ date: '2027-01-15' }],
    });
    expect(result.current.selectedDay).toBeNull();
    act(() => result.current.toggleDay('2027-01-15'));
    expect(result.current.selectedDay).toBe('2027-01-15');
    act(() => result.current.stepDay(1));
    expect(result.current.selectedDay).toBe('2027-01-15');
  });

  it('steps aside while searching', () => {
    const { result, rerender } = renderHook(useDayPick, props);
    act(() => result.current.toggleDay('2026-12-09'));
    rerender({ ...props, searching: true });
    expect(result.current.selectedDay).toBeNull();
  });
});
