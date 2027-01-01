/** A downward swipe sends the Undo toast away without undoing anything. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { PanResponder } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

import { UndoToastProvider, useUndoToast } from './UndoToast';

const panCreate = jest.spyOn(PanResponder, 'create');

it('leaves on a swipe down, not on a short pull, and undoes nothing', () => {
  jest.useFakeTimers();
  const onUndo = jest.fn();
  let show!: ReturnType<typeof useUndoToast>['show'];
  function Host() {
    show = useUndoToast().show;
    return null;
  }
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <UndoToastProvider>
        <Host />
      </UndoToastProvider>
    );
  });
  act(() => show('Entry deleted', onUndo));
  const pull = (dy: number) => {
    const config = panCreate.mock.calls.at(-1)![0];
    act(() => {
      config.onPanResponderRelease!({} as never, { dy } as never);
    });
  };
  pull(10);
  expect(JSON.stringify(r.toJSON())).toContain('Entry deleted');
  pull(40);
  expect(r.toJSON()).toBeNull();
  expect(onUndo).not.toHaveBeenCalled();
  act(() => r.unmount());
  jest.useRealTimers();
});
