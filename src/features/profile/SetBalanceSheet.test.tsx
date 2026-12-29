/** "Set actual balance": what it says as you type, for an account and a card, what it saves, and its earlier corrections. */
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

const mockList = jest.fn(async (..._a: unknown[]) => [] as unknown[]);
const mockLater = jest.fn(async (..._a: unknown[]) => 0);
const mockSet = jest.fn(async (..._a: unknown[]) => ({ id: 'c9' }));
const mockRemove = jest.fn(async (..._a: unknown[]) => ({ table: 'balance_corrections', row: {} }));
jest.mock('@/db/balanceCorrections', () => ({
  getLaterEntriesMinor: (...a: unknown[]) => mockLater(...a),
  listBalanceCorrections: (...a: unknown[]) => mockList(...a),
  setActualBalance: (...a: unknown[]) => mockSet(...a),
  removeBalanceCorrection: (...a: unknown[]) => mockRemove(...a),
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
  SheetLink: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: `link:${p.label}`, ...p }),
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: `amount:${p.label}`, ...p }),
}));
jest.mock('@/components/FormInput', () => ({
  FormInput: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: `text:${p.label}`, ...p }),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

import { SetBalanceSheet } from './SetBalanceSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { dayMonthYear } from '@/lib/dateLabels';
import type { Account } from '@/types';

const account = (over: Partial<Account> = {}) =>
  ({
    id: 'a1',
    name: 'Bank',
    type: 'bank',
    currency: 'INR',
    currentBalanceMinor: 100_050,
    ...over,
  }) as Account;
let tree: ReactTestRenderer;
const onSaved = jest.fn();
const onRemoved = jest.fn();
const render = (acc = account()) =>
  act(async () => {
    tree = create(
      <SetBalanceSheet account={acc} onClose={jest.fn()} onSaved={onSaved} onRemoved={onRemoved} />
    );
  });
const field = () => tree.root.findAll((n) => String(n.props.testID).startsWith('amount:'))[0].props;
const save = () => tree.root.findByType(PrimaryButton).props;
const links = () => [
  ...new Set(
    tree.root.findAll((n) => String(n.props.testID).startsWith('link:')).map((n) => String(n.props.label))
  ),
];
const said = () =>
  tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(Infinity).join(''))
    .join(' | ');

beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => tree.unmount()));

it('shows the balance to the paisa and the difference, and saves only when there is one', async () => {
  await render();
  expect(said()).toContain('Bank is ₹1,000.50 in Yume.');
  expect(save().disabled).toBe(true);
  act(() => field().onChangeText('1000.5'));
  expect(said()).toContain('That matches your entries.');
  expect(save().disabled).toBe(true);
  act(() => field().onChangeText('900'));
  expect(said()).toContain('₹100.50 less than your entries say.');
  await act(async () => save().onPress());
  expect(mockSet).toHaveBeenCalledWith('a1', 90_000);
  expect(onSaved).toHaveBeenCalledWith({ id: 'c9' });
});

it('compares with today’s balance when entries are dated later', async () => {
  mockLater.mockResolvedValueOnce(-20_000);
  await render(account({ currentBalanceMinor: 80_000 }));
  expect(said()).toContain('Bank is ₹1,000 in Yume today.');
  expect(said()).toContain('Entries dated later (−₹200) come on top of what you type.');
  act(() => field().onChangeText('1000'));
  expect(said()).toContain('That matches your entries.');
  act(() => field().onChangeText('950'));
  expect(said()).toContain('₹50 less than your entries say.');
});

it('asks what a card owes', async () => {
  await render(account({ name: 'Card', type: 'credit_card', currentBalanceMinor: -500_000 }));
  expect(said()).toContain('Card is ₹5,000 owed in Yume.');
  expect(field().label).toBe('Owed on it now, as per the bank');
  act(() => field().onChangeText('6000'));
  expect(said()).toContain('₹1,000 more owed than your entries say.');
  await act(async () => save().onPress());
  expect(mockSet).toHaveBeenCalledWith('a1', -600_000);
});

it('keeps the figure when the save fails, and can’t save one past the limit', async () => {
  mockSet.mockRejectedValueOnce(new Error('disk full'));
  await render();
  act(() => field().onChangeText('5'));
  await act(async () => save().onPress());
  expect(said()).toContain('disk full');
  expect(field().value).toBe('5');
  expect(onSaved).not.toHaveBeenCalled();
  act(() => field().onChangeText('99999999999999999'));
  expect(save().disabled).toBe(true);
});

it('lists the last five corrections for removing, and says that older ones count', async () => {
  mockList.mockResolvedValueOnce(
    Array.from({ length: 7 }, (_, i) => ({
      id: `c${i}`,
      accountId: 'a1',
      date: '2026-12-01',
      amountMinor: i ? 100 : -2_470,
    }))
  );
  await render();
  expect(links()).toHaveLength(2);
  expect(links()[0]).toBe(`Remove −₹24.70 of ${dayMonthYear('2026-12-01')}`);
  expect(said()).toContain('The 2 corrections before those still count.');
  await act(async () => tree.root.findAllByProps({ label: links()[0] })[0].props.onPress());
  expect(mockRemove).toHaveBeenCalledWith('c0');
  expect(onRemoved).toHaveBeenCalledTimes(1);
});

it('says when the earlier ones couldn’t load', async () => {
  mockList.mockRejectedValueOnce(new Error('busy'));
  await render();
  expect(said()).toContain('Couldn’t load earlier corrections.');
});
