import {
  Animated,
  PanResponder,
  type PanResponderGestureState,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { act } from 'react-test-renderer';
import { renderHook } from '@/test-support/renderHook';
import { claimsSwipe, shouldCloseOnRelease, useSwipeToClose } from './useSwipeToClose';

it('ignores a dismissal callback from the previous opening', () => {
  const onClose = jest.fn();
  const create = jest.spyOn(PanResponder, 'create');
  const start = jest.fn();
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start, stop: jest.fn(), reset: jest.fn() });
  const hook = renderHook((visible: boolean) => useSwipeToClose({ enabled: visible, onClose, visible }), {
    initialProps: true,
  });
  try {
    act(() =>
      hook.result.current.onLayout({ nativeEvent: { layout: { height: 920 } } } as LayoutChangeEvent)
    );
    const callbacks = create.mock.calls[0][0];
    act(() => {
      callbacks.onPanResponderRelease?.(
        {} as GestureResponderEvent,
        { dy: 120, vy: 0.1 } as PanResponderGestureState
      );
    });
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 944 }));
    const finish = start.mock.calls[0][0];
    hook.rerender(false);
    hook.rerender(true);
    act(() => {
      finish({ finished: true });
    });
    expect(onClose).not.toHaveBeenCalled();
  } finally {
    hook.unmount();
    create.mockRestore();
    timing.mockRestore();
  }
});

describe('swipe a sheet down to close', () => {
  it('lets go after a long drag, or a short fast fling, and settles back otherwise', () => {
    expect(shouldCloseOnRelease(120, 0.1)).toBe(true);
    expect(shouldCloseOnRelease(40, 1.2)).toBe(true);
    expect(shouldCloseOnRelease(40, 0.2)).toBe(false);
    expect(shouldCloseOnRelease(10, 2)).toBe(false);
    expect(shouldCloseOnRelease(-80, 0)).toBe(false);
  });
});

describe('when a sheet takes a downward drag', () => {
  it('takes a mostly-vertical drag down from the top of its content', () => {
    expect(claimsSwipe(true, 0, 4, 30)).toBe(true);
  });
  it('leaves it to the content when scrolled down, sideways, tiny, upward or turned off', () => {
    expect(claimsSwipe(true, 120, 0, 30)).toBe(false);
    expect(claimsSwipe(true, 0, 40, 30)).toBe(false);
    expect(claimsSwipe(true, 0, 0, 5)).toBe(false);
    expect(claimsSwipe(true, 0, 0, -30)).toBe(false);
    expect(claimsSwipe(false, 0, 0, 30)).toBe(false);
  });
});
