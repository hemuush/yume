import { act } from 'react-test-renderer';
import type { SharedValue } from 'react-native-reanimated';
import { renderHook } from '@/test-support/renderHook';
import { layerAt, lyingBack, standing, useTilt } from './dialTilt';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
let mockReduce = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));

const flat = { value: 0 } as SharedValue<number>;
const lean = () => {
  const hook = renderHook(() => useTilt(flat, flat), { initialProps: undefined });
  const at = () => [hook.result.current.tilt.x.value, hook.result.current.tilt.y.value];
  return { hook, at };
};

afterEach(() => {
  mockReduce = false;
});

it('leans the ring to a finger and lets it go flat', () => {
  const { hook, at } = lean();
  act(() => hook.result.current.press(1, -0.5));
  expect(at()).toEqual([8.5, 17]);
  act(() => hook.result.current.release());
  expect(at()).toEqual([0, 0]);
  act(() => hook.result.current.nod(0));
  expect(at()).toEqual([0, 0]);
  hook.unmount();
});

it('keeps the ring flat with reduced motion', () => {
  mockReduce = true;
  const { hook, at } = lean();
  act(() => {
    hook.result.current.press(1, 1);
    hook.result.current.nod(1);
  });
  expect(at()).toEqual([0, 0]);
  hook.unmount();
});

it('stands the ring up as Home opens and leaves it upright', () => {
  expect(standing(0)).toBe(66);
  expect(standing(1050)).toBeCloseTo(0);
  expect(standing(1700)).toBeCloseTo(0);
});

it('lays the ring back only once Home scrolls, and no further than its limit', () => {
  expect(lyingBack(0)).toBe(0);
  expect(lyingBack(-80)).toBe(0);
  expect(lyingBack(230)).toBe(46);
  expect(lyingBack(2000)).toBe(46);
});

it('draws every layer in one place while the ring is flat, and parts them as it leans', () => {
  const moved = (y: number, depth: number) => (layerAt(0, y, depth)[1] as { translateX: number }).translateX;
  expect(moved(0, 34)).toBe(0);
  expect(moved(17, 34)).toBeGreaterThan(moved(17, 14));
  expect(moved(17, 0)).toBe(0);
});
