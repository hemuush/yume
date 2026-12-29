import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { NextOccurrenceSheet } from './NextOccurrenceSheet';
import { SheetTabs } from '@/components/SheetTabs';
import { PrimaryButton } from '@/components/PrimaryButton';
import { AmountField } from '@/components/AmountField';
import { DateField } from '@/components/DateField';
import { changeNextOccurrence, undoOccurrenceChange } from '@/db/recurringOccurrence';
import type { RecurringRule } from '@/types';
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => (
    <>
      {children}
      {footer}
    </>
  ),
}));
jest.mock('@/components/DateField', () => ({ DateField: () => null }));
jest.mock('@/db/recurringOccurrence', () => ({
  changeNextOccurrence: jest.fn(async () => ({ ruleId: 'r' })),
  undoOccurrenceChange: jest.fn(async () => {}),
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
const rule = {
  id: 'r',
  amountMinor: 12345,
  nextRunDate: '2026-10-20',
  frequency: 'monthly',
  intervalCount: 1,
  endDate: null,
} as RecurringRule;
let tree: ReactTestRenderer;
afterEach(() => {
  act(() => tree?.unmount());
  jest.resetAllMocks();
});
it('preserves stored paise when the occurrence amount is untouched', async () => {
  (changeNextOccurrence as jest.Mock).mockResolvedValue(undefined);
  await act(async () => {
    tree = create(<NextOccurrenceSheet rule={rule} onClose={jest.fn()} onSaved={jest.fn()} />);
  });
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(changeNextOccurrence).toHaveBeenCalledWith('r', rule.nextRunDate, {
    kind: 'change',
    date: rule.nextRunDate,
    amountMinor: 12345,
  });
});
it.each([
  ['the day before the run after it', null, '2026-11-19'],
  ['the end of the entry', '2026-10-31', '2026-10-31'],
])('can be put off no further than %s', async (_until, endDate, latest) => {
  await act(async () => {
    tree = create(
      <NextOccurrenceSheet rule={{ ...rule, endDate }} onClose={jest.fn()} onSaved={jest.fn()} />
    );
  });
  expect(tree.root.findByType(DateField).props).toMatchObject({ minDate: '2026-10-20', maxDate: latest });
});
it('quantizes a new amount and prevents a second submission while saving', async () => {
  let resolve!: () => void;
  (changeNextOccurrence as jest.Mock).mockReturnValue(
    new Promise<void>((r) => {
      resolve = r;
    })
  );
  await act(async () => {
    tree = create(<NextOccurrenceSheet rule={rule} onClose={jest.fn()} onSaved={jest.fn()} />);
  });
  act(() => tree.root.findByType(AmountField).props.onChangeText('200'));
  act(() => tree.root.findByType(SheetTabs).props.onChange('confirm'));
  let pending!: Promise<void>;
  act(() => {
    const press = tree.root.findByType(PrimaryButton).props.onPress;
    pending = press();
    void press();
  });
  expect(changeNextOccurrence).toHaveBeenCalledTimes(1);
  expect((changeNextOccurrence as jest.Mock).mock.calls[0][2]).toMatchObject({
    kind: 'confirm',
    amountMinor: 20000,
  });
  await act(async () => {
    resolve();
    await pending;
  });
});
it('drops an old error when another tab is opened', async () => {
  (changeNextOccurrence as jest.Mock).mockRejectedValue(new Error('Enter a valid amount.'));
  await act(async () => {
    tree = create(<NextOccurrenceSheet rule={rule} onClose={jest.fn()} onSaved={jest.fn()} />);
  });
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(JSON.stringify(tree.toJSON())).toContain('Enter a valid amount');
  act(() => tree.root.findByType(SheetTabs).props.onChange('skip'));
  expect(JSON.stringify(tree.toJSON())).not.toContain('Enter a valid amount');
});
it.each([
  ['skip', 'Skipped'],
  ['confirm', 'Payment recorded'],
] as const)('offers Undo after %s', async (action, said) => {
  const undo = { ruleId: 'r' };
  (changeNextOccurrence as jest.Mock).mockResolvedValue(undo);
  const onSaved = jest.fn();
  await act(async () => {
    tree = create(
      <NextOccurrenceSheet
        rule={{ ...rule, type: 'expense' }}
        initialAction={action}
        onClose={jest.fn()}
        onSaved={onSaved}
      />
    );
  });
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(mockShowUndo).toHaveBeenCalledWith(said, expect.any(Function));
  await act(async () => mockShowUndo.mock.calls[0][1]());
  expect(undoOccurrenceChange).toHaveBeenCalledWith(undo);
});

it('offers no Undo for a change of the date or amount, nor after a failed save', async () => {
  const onSaved = jest.fn();
  await act(async () => {
    tree = create(<NextOccurrenceSheet rule={rule} onClose={jest.fn()} onSaved={onSaved} />);
  });
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(onSaved).toHaveBeenCalledTimes(1);
  (changeNextOccurrence as jest.Mock).mockRejectedValue(new Error('This occurrence has changed'));
  act(() => tree.root.findByType(SheetTabs).props.onChange('skip'));
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(mockShowUndo).not.toHaveBeenCalled();
  expect(tree.root.findByType(PrimaryButton).props).toMatchObject({ title: 'Skip it', disabled: false });
});
it('calls money coming in income', async () => {
  (changeNextOccurrence as jest.Mock).mockResolvedValue({ ruleId: 'r' });
  await act(async () => {
    tree = create(
      <NextOccurrenceSheet
        rule={{ ...rule, type: 'income' }}
        initialAction="confirm"
        onClose={jest.fn()}
        onSaved={jest.fn()}
      />
    );
  });
  expect(tree.root.findByType(DateField).props.label).toBe('Received on');
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(mockShowUndo).toHaveBeenCalledWith('Income recorded', expect.any(Function));
});
