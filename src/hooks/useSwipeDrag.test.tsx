import { create, act } from 'react-test-renderer';
import { PanResponder } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

import { useSwipeDrag } from './useSwipeDrag';
import { haptics } from '@/lib/haptics';

type Config = Parameters<typeof PanResponder.create>[0];
const g = (dx: number, dy = 0) => ({ dx, dy }) as never;
const e = {} as never;

function mount(onStep: jest.Mock, canStepForward: boolean, canStepBack = true) {
  let config!: Config;
  jest.spyOn(PanResponder, 'create').mockImplementation((c) => {
    config = c;
    return { panHandlers: {} as never, getInteractionHandle: () => undefined };
  });
  function Probe() {
    useSwipeDrag(onStep, canStepForward, canStepBack);
    return null;
  }
  act(() => {
    create(<Probe />);
  });
  return config;
}

describe('useSwipeDrag', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());
  // The content slides out first; the step happens when it has gone.
  const slideOut = () => act(() => void jest.advanceTimersByTime(150));

  it('takes over mostly-horizontal drags and leaves vertical ones to the list', () => {
    const c = mount(jest.fn(), true);
    expect(c.onMoveShouldSetPanResponder?.(e, g(30, 4))).toBe(true);
    expect(c.onMoveShouldSetPanResponder?.(e, g(30, 28))).toBe(false);
    expect(c.onMoveShouldSetPanResponder?.(e, g(6, 0))).toBe(false);
  });

  it('steps back on a long drag right and forward on a long drag left', () => {
    const onStep = jest.fn();
    const c = mount(onStep, true);
    c.onPanResponderRelease?.(e, g(80));
    expect(onStep).not.toHaveBeenCalled();
    slideOut();
    expect(onStep).toHaveBeenLastCalledWith(-1);
    c.onPanResponderRelease?.(e, g(-80));
    slideOut();
    expect(onStep).toHaveBeenLastCalledWith(1);
    expect(onStep).toHaveBeenCalledTimes(2);
  });

  it('does not step on a short drag', () => {
    const onStep = jest.fn();
    mount(onStep, true).onPanResponderRelease?.(e, g(30));
    expect(onStep).not.toHaveBeenCalled();
  });

  it('bounces off the current period instead of stepping forward', () => {
    const onStep = jest.fn();
    const c = mount(onStep, false);
    c.onPanResponderRelease?.(e, g(-90));
    expect(onStep).not.toHaveBeenCalled();
    expect(haptics.tap).toHaveBeenCalledTimes(1);
    c.onPanResponderRelease?.(e, g(90));
    slideOut();
    expect(onStep).toHaveBeenCalledWith(-1);
  });

  it('does not step back where there is no earlier page, and springs back', () => {
    const onStep = jest.fn();
    mount(onStep, true, false).onPanResponderRelease?.(e, g(90));
    slideOut();
    expect(onStep).not.toHaveBeenCalled();
  });

  it('does not take a second swipe while the first is still sliding out, and then steps once', () => {
    const onStep = jest.fn();
    const c = mount(onStep, true);
    c.onPanResponderRelease?.(e, g(80));
    expect(c.onMoveShouldSetPanResponder?.(e, g(40, 2))).toBe(false);
    slideOut();
    expect(onStep).toHaveBeenCalledTimes(1);
    expect(c.onMoveShouldSetPanResponder?.(e, g(40, 2))).toBe(true);
  });

  it('does not hand a started swipe over to a view around it', () => {
    const c = mount(jest.fn(), true);
    expect(c.onPanResponderTerminationRequest?.(e, g(40))).toBe(false);
  });

  it('cancels a delayed swipe when its view changes before the slide finishes', () => {
    const before = jest.fn();
    const after = jest.fn();
    const capture = jest.spyOn(PanResponder, 'create').mockReturnValue({
      panHandlers: {} as never,
      getInteractionHandle: () => undefined,
    });
    function Probe({ scope, step }: { scope: string; step: typeof before }) {
      useSwipeDrag(step, true, true, scope);
      return null;
    }
    let tree!: ReturnType<typeof create>;
    try {
      act(() => {
        tree = create(<Probe scope="week" step={before} />);
      });
      const responder = capture.mock.calls.at(-1)![0];
      act(() => void responder.onPanResponderRelease?.(e, g(80)));
      act(() => tree.update(<Probe scope="month" step={after} />));
      slideOut();
      expect(before).not.toHaveBeenCalled();
      expect(after).not.toHaveBeenCalled();
      act(() => void responder.onPanResponderRelease?.(e, g(80)));
      slideOut();
      expect(after).toHaveBeenCalledWith(-1);
    } finally {
      act(() => tree.unmount());
      capture.mockRestore();
    }
  });
});
