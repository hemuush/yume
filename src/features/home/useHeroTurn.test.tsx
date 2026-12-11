import { act } from 'react-test-renderer';
import { withTiming } from 'react-native-reanimated';
import { renderHook } from '@/test-support/renderHook';
import { useHeroTurn } from './useHeroTurn';

jest.mock('react-native-reanimated', () => {
  const mock = require('@/test-support/reanimatedMock').createReanimatedMock();
  return { ...mock, withTiming: jest.fn(mock.withTiming) };
});
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));

it('finishes one month turn using the latest figures for the arriving month', () => {
  const initial: Parameters<typeof useHeroTurn>[0] = {
    periodKey: 'nov',
    direction: 1,
    incomeMinor: 100,
    spentMinor: 20,
    savingsMinor: 0,
    surplusMinor: 80,
    carryMinor: 0,
    dueMinor: null,
    canStepForward: true,
    onStep: jest.fn(),
    onPeriodDisplayed: jest.fn(),
  };
  const hook = renderHook(useHeroTurn, { initialProps: initial });
  try {
    hook.rerender({ ...initial, periodKey: 'dec' });
    const slideOut = jest.mocked(withTiming).mock.calls[1][2];
    hook.rerender({ ...initial, periodKey: 'dec', dueMinor: 20 });
    expect(hook.result.current.displayed.periodKey).toBe('nov');
    expect(withTiming).toHaveBeenCalledTimes(2);

    act(() => slideOut?.(true));
    expect(hook.result.current.displayed).toMatchObject({ periodKey: 'dec', dueMinor: 20 });
    expect(initial.onPeriodDisplayed).toHaveBeenLastCalledWith('dec');

    hook.rerender({ ...initial, periodKey: 'dec', dueMinor: 25 });
    expect(hook.result.current.displayed.dueMinor).toBe(25);
    expect(withTiming).toHaveBeenCalledTimes(4);
  } finally {
    hook.unmount();
  }
});
