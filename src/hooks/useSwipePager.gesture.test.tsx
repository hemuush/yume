import { create, act } from 'react-test-renderer';
import { PanResponder } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

import { PAGER_GIVE_UP_MS, useSwipePager } from './useSwipePager';

type Config = Parameters<typeof PanResponder.create>[0];
const g = (dx: number, dy = 0) => ({ dx, dy }) as never;
const e = {} as never;
let tree: ReturnType<typeof create>;

afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

function mount(onStep: jest.Mock) {
  let config!: Config;
  jest.spyOn(PanResponder, 'create').mockImplementation((c) => {
    config = c;
    return { panHandlers: {} as never, getInteractionHandle: () => undefined };
  });
  let measure!: ReturnType<typeof useSwipePager>['onLayout'];
  function Probe() {
    measure = useSwipePager({ onStep, canBack: true, canForward: true, periodKey: 'a' }).onLayout;
    return null;
  }
  act(() => {
    tree = create(<Probe />);
  });
  measure({ nativeEvent: { layout: { width: 300 } } } as never);
  return config;
}

describe('useSwipePager gesture', () => {
  it('claims a mostly-horizontal drag and refuses to hand it to a view around it', () => {
    const c = mount(jest.fn());
    expect(c.onMoveShouldSetPanResponder?.(e, g(30, 4))).toBe(true);
    expect(c.onMoveShouldSetPanResponder?.(e, g(30, 28))).toBe(false);
    // The day swipe around the week block asks to take the drag over once it starts: the answer is no.
    expect(c.onPanResponderTerminationRequest?.(e, g(30))).toBe(false);
  });

  it('steps back on a long drag right and forward on a long drag left', () => {
    const onStep = jest.fn();
    const c = mount(onStep);
    c.onPanResponderRelease?.(e, g(80));
    expect(onStep).toHaveBeenLastCalledWith(-1);
    c.onPanResponderRelease?.(e, g(-80));
    expect(onStep).toHaveBeenLastCalledWith(1);
  });

  it('cancels an old fallback when a new drag starts', () => {
    jest.useFakeTimers();
    try {
      const c = mount(jest.fn());
      const pendingBeforeSwipe = jest.getTimerCount();
      c.onPanResponderRelease?.(e, g(80));
      expect(jest.getTimerCount()).toBe(pendingBeforeSwipe + 1);
      c.onPanResponderGrant?.(e, g(15));
      expect(jest.getTimerCount()).toBe(pendingBeforeSwipe);
      jest.advanceTimersByTime(PAGER_GIVE_UP_MS);
    } finally {
      jest.useRealTimers();
    }
  });
});
