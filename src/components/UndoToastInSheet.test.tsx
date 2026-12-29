/** An Undo offered while a sheet stays open is drawn inside that sheet's own window, where it can be seen and pressed. */
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import { useEffect } from 'react';
import { AccessibilityInfo, Modal } from 'react-native';

jest.unmock('@/components/SheetFlow');
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  initialWindowMetrics: null,
}));

import { SheetFlow } from './SheetFlow';
import { UndoToastProvider, useUndoToast } from './UndoToast';

jest.useFakeTimers();

let show!: ReturnType<typeof useUndoToast>['show'];
function Probe() {
  const toast = useUndoToast();
  useEffect(() => {
    show = toast.show;
  }, [toast]);
  return null;
}
const app = (sheets: { key: string; visible?: boolean }[]) => (
  <UndoToastProvider>
    <Probe />
    {sheets.map(({ key, visible }) => (
      <SheetFlow key={key} visible={visible}>
        {null}
      </SheetFlow>
    ))}
  </UndoToastProvider>
);
const buttons = (within: Pick<ReactTestRenderer['root'], 'findAll'>) =>
  within.findAll((n) => n.props.accessibilityLabel === 'Undo' && typeof n.props.onPress === 'function', {
    deep: false,
  });

it('draws it in the front sheet, once, and over the screen again when the sheet closes', () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(app([{ key: 'loan' }]));
  });
  const undo = jest.fn();
  act(() => show('Loan updated', undo));
  expect(buttons(tree.root)).toHaveLength(1);
  expect(buttons(tree.root.findByType(Modal))).toHaveLength(1);

  act(() => tree.update(app([{ key: 'loan' }, { key: 'account' }])));
  expect(buttons(tree.root)).toHaveLength(1);
  expect(buttons(tree.root.findAllByType(Modal)[1])).toHaveLength(1);

  act(() => tree.update(app([])));
  expect(tree.root.findAllByType(Modal)).toHaveLength(0);
  expect(buttons(tree.root)).toHaveLength(1);
  // Moving between windows is not a new message to a screen reader.
  expect(announce).toHaveBeenCalledTimes(1);

  act(() => buttons(tree.root)[0].props.onPress());
  expect(undo).toHaveBeenCalledTimes(1);
  expect(buttons(tree.root)).toHaveLength(0);
  announce.mockRestore();
});

it('leaves a sheet that is not showing out of it', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(app([{ key: 'rule', visible: false }]));
  });
  act(() => show('Skipped', jest.fn()));
  expect(buttons(tree.root)).toHaveLength(1);
});
