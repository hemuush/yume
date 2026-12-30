/** Editing one Friends & family entry: what it opens with, what it saves, and a failed save. */
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

const mockUpdate = jest.fn(async (..._a: unknown[]) => [] as unknown[]);
jest.mock('@/db/people', () => ({ updateLedgerEntry: (...a: unknown[]) => mockUpdate(...a) }));
jest.mock('@/components/AmountField', () => ({ AmountField: () => null }));
jest.mock('@/components/FormInput', () => ({ FormInput: () => null }));
jest.mock('@/components/DateField', () => ({ DateField: () => null }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

import { AmountField } from '@/components/AmountField';
import { DateField } from '@/components/DateField';
import { FormInput } from '@/components/FormInput';
import { PrimaryButton } from '@/components/PrimaryButton';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import type { PersonLedgerEntry } from '@/types';
import { EditLedgerEntrySheet } from './EditLedgerEntrySheet';

const entry = (over: Partial<PersonLedgerEntry> = {}) =>
  ({
    id: 'e1',
    personId: 'p',
    amountMinor: -12_345,
    date: '2026-04-01',
    note: 'Rent',
    transactionId: null,
    ...over,
  }) as PersonLedgerEntry;
let tree: ReactTestRenderer;
const onSaved = jest.fn();
const render = (e = entry()) =>
  act(async () => {
    tree = create(<EditLedgerEntrySheet entry={e} onClose={jest.fn()} onSaved={onSaved} />);
  });
const button = () => tree.root.findByType(PrimaryButton).props;
const said = () => tree.root.findAllByType(Text).map((t) => String(t.props.children));
beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => tree.unmount()));

it('opens on the amount without its sign, saves nothing unchanged, and keeps paise when only the note changes', async () => {
  await render();
  expect(tree.root.findByType(AmountField).props.value).toBe('123.45');
  expect(button().disabled).toBe(true);
  act(() => tree.root.findByType(FormInput).props.onChangeText(' Rent '));
  expect(button().disabled).toBe(true);
  act(() => tree.root.findByType(FormInput).props.onChangeText('April rent'));
  await act(async () => button().onPress());
  expect(mockUpdate).toHaveBeenCalledWith('e1', {
    amountMinor: 12_345,
    date: '2026-04-01',
    note: 'April rent',
  });
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it('says that the account changes too, only when the entry moved money', async () => {
  const hint = 'Its entry in Activity and the account balance change with it.';
  await render();
  expect(said()).not.toContain(hint);
  act(() => tree.unmount());
  await render(entry({ transactionId: 't1' }));
  expect(said()).toContain(hint);
});

it('reaches no further than today, or the day it already has when that is ahead', async () => {
  const today = toLocalIsoDate(new Date());
  await render();
  expect(tree.root.findByType(DateField).props.maxDate).toBe(today);
  act(() => tree.unmount());
  const ahead = addDaysToIsoDate(today, 9);
  await render(entry({ date: ahead }));
  expect(tree.root.findByType(DateField).props.maxDate).toBe(ahead);
});

it('stays open with the reason when the save fails', async () => {
  mockUpdate.mockRejectedValueOnce(new Error('Enter a valid amount'));
  await render();
  act(() => tree.root.findByType(AmountField).props.onChangeText(''));
  await act(async () => button().onPress());
  expect(said()).toContain('Enter a valid amount');
  expect(onSaved).not.toHaveBeenCalled();
  expect(button()).toMatchObject({ title: 'Save changes', disabled: false });
});
