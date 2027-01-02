/**
 * The undo toast: it speaks for TalkBack (it never takes focus), its Undo link is a labelled button that
 * runs the undo and closes the toast, and a delete landing mid-toast queues behind it.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { useEffect } from 'react';
import { AccessibilityInfo, Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { onTransactionsChanged } from '@/lib/dataEvents';
import { setDialogOpen } from './dialogOpen';
import { UndoToastProvider, useUndoToast, useUndoToastLift } from './UndoToast';

jest.useFakeTimers();

let show!: (message: string, onUndo: () => void | Promise<void>) => void;
function Probe() {
  const ctx = useUndoToast();
  useEffect(() => {
    show = ctx.show;
  }, [ctx]);
  return null;
}

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const undoButton = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === 'Undo' && typeof n.props.onPress === 'function')[0];

let announce: jest.SpyInstance;
beforeEach(() => {
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});
afterEach(() => announce.mockRestore());

function render() {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <UndoToastProvider>
        <Probe />
      </UndoToastProvider>
    );
  });
  return tree;
}

describe('UndoToast', () => {
  it('rises above a button a screen keeps in the corner, and comes back down with it', () => {
    function Corner({ lift }: { lift: number }) {
      useUndoToastLift(lift);
      return null;
    }
    const app = (lift: number) => (
      <UndoToastProvider>
        <Probe />
        <Corner lift={lift} />
      </UndoToastProvider>
    );
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(app(68));
    });
    act(() => show('Deleted A', jest.fn()));
    const bottoms = () =>
      tree.root
        .findAll((n) => Array.isArray(n.props.style) && n.props.pointerEvents === 'box-none')
        .flatMap((n) => (n.props.style as { bottom?: number }[]).map((s) => s?.bottom))
        .filter((b) => typeof b === 'number');
    expect(bottoms()).toContain(80);
    act(() => tree.update(app(0)));
    expect(bottoms()).toContain(12);
    expect(bottoms()).not.toContain(80);
    act(() => tree.unmount());
  });

  it('consumes a rapid double tap once without dismissing the next queued toast', () => {
    const tree = render();
    const first = jest.fn();
    const second = jest.fn();
    act(() => {
      show('Deleted A', first);
      show('Deleted B', second);
    });
    const press = undoButton(tree)!.props.onPress;
    act(() => {
      press();
      press();
    });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Deleted B');
    act(() => tree.unmount());
  });

  it('ignores an expired button while the next toast is visible', () => {
    const tree = render();
    const first = jest.fn();
    act(() => show('Deleted A', first));
    const press = undoButton(tree)!.props.onPress;
    act(() => show('Deleted B', jest.fn()));
    act(() => jest.advanceTimersByTime(4000));
    act(() => press());
    expect(first).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Deleted B');
    act(() => tree.unmount());
  });

  it('cancels its dismissal timer on unmount', () => {
    const tree = render();
    const schedule = jest.spyOn(global, 'setTimeout');
    const cancel = jest.spyOn(global, 'clearTimeout');
    act(() => show('Deleted A', jest.fn()));
    const timerIndex = schedule.mock.calls.findIndex((args) => args[1] === 4000);
    const timer = schedule.mock.results[timerIndex].value;
    act(() => show('Deleted B', jest.fn()));
    act(() => tree.unmount());
    expect(cancel).toHaveBeenCalledWith(timer);
    schedule.mockRestore();
    cancel.mockRestore();
  });

  it('announces the message for TalkBack when it appears', () => {
    const tree = render();
    expect(announce).not.toHaveBeenCalled();
    act(() => show('Deleted Lunch', jest.fn()));
    expect(texts(tree)).toContain('Deleted Lunch');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Deleted Lunch. Undo available.');
  });

  it('has an Undo button that runs the undo once and closes the toast', () => {
    const tree = render();
    const onUndo = jest.fn();
    act(() => show('Deleted Lunch', onUndo));
    const undo = undoButton(tree)!;
    expect(undo.props.accessibilityRole).toBe('button');
    act(() => undo.props.onPress());
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(texts(tree)).not.toContain('Deleted Lunch');
  });

  it('tells the screen in front that the data went back, only once the undo has finished', async () => {
    const heard = jest.fn();
    const stop = onTransactionsChanged(heard);
    const tree = render();
    let finish!: () => void;
    act(() => show('Deleted Lunch', () => new Promise<void>((resolve) => (finish = resolve))));
    act(() => undoButton(tree)!.props.onPress());
    expect(heard).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
  });

  it('gives the Undo link a touch target past its ~18dp word', () => {
    const tree = render();
    act(() => show('Deleted Lunch', jest.fn()));
    const { top, bottom } = undoButton(tree)!.props.hitSlop;
    expect(top + bottom + 18).toBeGreaterThanOrEqual(48);
  });

  it('queues a second delete, announcing it only when its turn comes', () => {
    const tree = render();
    act(() => show('Deleted A', jest.fn()));
    act(() => show('Deleted B', jest.fn()));
    expect(texts(tree).join(' ')).toContain('+1 more');
    expect(announce).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(4000));
    expect(texts(tree)).toContain('Deleted B');
    expect(announce).toHaveBeenLastCalledWith('Deleted B. Undo available.');
  });

  it('stays as long as the phone’s accessibility timeout asks for', async () => {
    const longer = jest.mocked(AccessibilityInfo.getRecommendedTimeoutMillis).mockResolvedValueOnce(10000);
    const tree = render();
    await act(async () => show('Deleted Lunch', jest.fn()));
    expect(longer).toHaveBeenCalledWith(4000);
    act(() => jest.advanceTimersByTime(9000));
    expect(texts(tree)).toContain('Deleted Lunch');
    act(() => jest.advanceTimersByTime(1000));
    expect(texts(tree)).not.toContain('Deleted Lunch');
  });

  it('closes itself after a few seconds', () => {
    const tree = render();
    act(() => show('Deleted Lunch', jest.fn()));
    act(() => jest.advanceTimersByTime(4000));
    expect(texts(tree)).not.toContain('Deleted Lunch');
  });
});

it('waits under a dialog, and has its full time once that is answered', () => {
  const tree = render();
  act(() => show('Changes saved', jest.fn()));
  setDialogOpen(true);
  try {
    act(() => jest.advanceTimersByTime(20_000));
    expect(texts(tree)).toContain('Changes saved');
  } finally {
    setDialogOpen(false);
  }
  act(() => jest.advanceTimersByTime(3_900));
  expect(texts(tree)).toContain('Changes saved');
  act(() => jest.advanceTimersByTime(1_000));
  expect(texts(tree)).not.toContain('Changes saved');
  act(() => tree.unmount());
});
