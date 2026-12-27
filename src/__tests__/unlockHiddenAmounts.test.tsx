/**
 * With "Hide amounts" and App lock on, no sheet shows or uncovers a hidden amount before the phone's own unlock:
 * the category switch, a scheduled entry's amount, an account's opening balance and type, and editing an entry.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import type { ReactElement } from 'react';

jest.setTimeout(120000);

let mockHide = true;
let mockLocked = true;
const mockAuthenticate = jest.fn();
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
jest.mock('@/lib/AppLockContext', () => ({ useAppLock: () => ({ lockEnabled: mockLocked }) }));
jest.mock('@/lib/appLock', () => ({ authenticate: () => mockAuthenticate() }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer, visible }: { children: unknown; footer?: unknown; visible?: boolean }) =>
    visible === false
      ? null
      : require('react').createElement(require('react').Fragment, null, children, footer),
  SheetLink: () => null,
}));
jest.mock('@/components/AmountField', () => ({ AmountField: () => null }));
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: jest.fn() }) }));
jest.mock('@/features/goals/AccountReservations', () => ({ AccountReservations: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useNavigation: () => ({ getState: () => ({ routes: [{ name: '(tabs)' }], index: 0 }) }),
}));
const mockUpdateCategory = jest.fn(async (..._a: unknown[]) => true);
const mockUpdateAccount = jest.fn(async (..._a: unknown[]) => ({}));
jest.mock('@/db/ledger', () => ({
  updateCategory: (...a: unknown[]) => mockUpdateCategory(...a),
  updateAccount: (...a: unknown[]) => mockUpdateAccount(...a),
  listAccounts: async () => [],
  getAccountTransactionCount: async () => 0,
  getAccountRuleCounts: async () => ({ active: 0, paused: 0 }),
  getTransactionLink: async () => null,
}));

import { AmountField } from '@/components/AmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SettingsRow } from '@/components/SettingsRow';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { Chip } from '@/components/Chip';
import { AddCategoryModal } from '@/features/categories/AddCategoryModal';
import { RuleModal } from '@/features/recurring/RuleModal';
import { NextOccurrenceSheet } from '@/features/recurring/NextOccurrenceSheet';
import { AccountDetailModal } from '@/features/profile/AccountDetailModal';
import { TransactionDetailModal } from '@/features/transactions/TransactionDetailModal';

const category = (over: object) =>
  ({ kind: 'expense', parentId: null, icon: 'food', color: '#FF9E7D', isSensitive: false, ...over }) as any;
const sip = category({ id: 'sip', name: 'SIP', isSensitive: true, ownIsSensitive: true });
const food = category({ id: 'food', name: 'Food' });
const bank = {
  id: 'bank',
  name: 'Bank',
  type: 'bank',
  currency: 'INR',
  openingBalanceMinor: 500000,
  currentBalanceMinor: 500000,
  investment: null,
} as any;
const savings = { ...bank, id: 'savings', name: 'Savings', type: 'savings' };
const rule = {
  id: 'r1',
  type: 'expense',
  accountId: 'bank',
  toAccountId: null,
  categoryId: 'sip',
  amountMinor: 750000,
  note: '',
  frequency: 'monthly',
  intervalCount: 1,
  nextRunDate: '2027-01-01',
  endDate: null,
  active: true,
} as any;
const entry = {
  id: 't1',
  type: 'expense',
  accountId: 'bank',
  toAccountId: null,
  categoryId: 'sip',
  amountMinor: 750000,
  date: '2026-01-15',
  note: '',
  splitId: null,
  createdAt: '',
} as any;

let tree: ReactTestRenderer | undefined;
async function render(element: ReactElement) {
  await act(async () => {
    tree = create(element);
  });
  return tree!;
}
const press = (node: { props: { onPress?: unknown } }) =>
  act(async () => {
    await (node.props.onPress as () => unknown)();
  });
const button = (t: ReactTestRenderer, title: string) =>
  t.root.findAllByType(PrimaryButton).find((b) => b.props.title === title)!;
const amounts = (t: ReactTestRenderer) => t.root.findAllByType(AmountField).map((f) => f.props.value);
const hiddenRow = (t: ReactTestRenderer) =>
  t.root.findAllByType(SettingsRow).find((r) => r.props.value === '••••');

beforeEach(() => {
  mockHide = true;
  mockLocked = true;
  mockAuthenticate.mockReset().mockResolvedValue(false);
  mockUpdateCategory.mockClear();
  mockUpdateAccount.mockClear();
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
});

const categorySheet = (edited = sip) => (
  <AddCategoryModal
    visible
    category={edited}
    allCategories={[sip, food]}
    onClose={jest.fn()}
    onSaved={jest.fn()}
  />
);
const ruleSheet = (edited = rule) => (
  <RuleModal
    visible
    editing={edited}
    accounts={[bank, savings]}
    categories={[sip, food]}
    onClose={jest.fn()}
    onSaved={jest.fn()}
    onDeleted={jest.fn()}
  />
);

it('turns “Treat as sensitive” off only after unlocking', async () => {
  const t = await render(categorySheet());
  act(() => t.root.findByType(ToggleSwitch).props.onChange(false));
  await press(button(t, 'Save changes'));
  expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  expect(mockUpdateCategory).not.toHaveBeenCalled();

  mockAuthenticate.mockResolvedValue(true);
  await press(button(t, 'Save changes'));
  expect(mockUpdateCategory).toHaveBeenCalledWith('sip', expect.objectContaining({ isSensitive: false }));
});

it('does not ask to save a category that stays hidden, or was never hidden', async () => {
  let t = await render(categorySheet());
  await press(button(t, 'Save changes'));
  act(() => t.unmount());
  t = await render(categorySheet(food));
  await press(button(t, 'Save changes'));
  expect(mockUpdateCategory).toHaveBeenCalledTimes(2);
  expect(mockAuthenticate).not.toHaveBeenCalled();
});

it('masks a hidden scheduled entry’s amount until it is unlocked', async () => {
  const t = await render(ruleSheet());
  expect(amounts(t)).toEqual([]);
  await press(hiddenRow(t)!);
  expect(amounts(t)).toEqual([]);

  mockAuthenticate.mockResolvedValue(true);
  await press(hiddenRow(t)!);
  expect(amounts(t)).toEqual(['7500']);
  expect(hiddenRow(t)).toBeUndefined();
});

it('shows an ordinary scheduled entry’s amount, and every amount when either setting is off', async () => {
  let t = await render(ruleSheet({ ...rule, categoryId: 'food' }));
  expect(amounts(t)).toEqual(['7500']);
  act(() => t.unmount());
  mockLocked = false;
  t = await render(ruleSheet());
  expect(amounts(t)).toEqual(['7500']);
  act(() => t.unmount());
  mockLocked = true;
  mockHide = false;
  t = await render(ruleSheet());
  expect(amounts(t)).toEqual(['7500']);
});

it('masks the amount of one occurrence of a hidden scheduled entry too', async () => {
  const t = await render(
    <NextOccurrenceSheet rule={rule} sensitive onClose={jest.fn()} onSaved={jest.fn()} />
  );
  expect(amounts(t)).toEqual([]);
  expect(hiddenRow(t)).toBeDefined();
});

it('masks a savings account’s opening balance, and unlocks before changing it to a type that shows', async () => {
  const t = await render(<AccountDetailModal account={savings} onClose={jest.fn()} onChanged={jest.fn()} />);
  expect(amounts(t)).toEqual([]);
  expect(hiddenRow(t)).toBeDefined();
  // Saved without unlocking: the amount it had is kept.
  await press(button(t, 'Save changes'));
  expect(mockUpdateAccount).toHaveBeenCalledWith(
    'savings',
    expect.objectContaining({ openingBalanceMinor: 500000 })
  );
  expect(mockAuthenticate).not.toHaveBeenCalled();

  mockUpdateAccount.mockClear();
  const bankChip = t.root.findAllByType(Chip).find((c) => c.props.label === 'Bank')!;
  act(() => bankChip.props.onPress());
  await press(button(t, 'Save changes'));
  expect(mockUpdateAccount).not.toHaveBeenCalled();
  mockAuthenticate.mockResolvedValue(true);
  await press(button(t, 'Save changes'));
  expect(mockUpdateAccount).toHaveBeenCalledWith('savings', expect.objectContaining({ type: 'bank' }));
});

it('unlocks before opening a hidden entry’s edit form, and opens an ordinary one straight away', async () => {
  const onEdit = jest.fn();
  const sheet = (tx: object) => (
    <TransactionDetailModal
      tx={tx as any}
      accounts={[bank, savings]}
      categories={[sip, food]}
      onClose={jest.fn()}
      onEdit={onEdit}
      onChanged={jest.fn()}
    />
  );
  let t = await render(sheet(entry));
  await press(button(t, 'Edit'));
  expect(onEdit).not.toHaveBeenCalled();
  mockAuthenticate.mockResolvedValue(true);
  await press(button(t, 'Edit'));
  expect(onEdit).toHaveBeenCalledTimes(1);
  act(() => t.unmount());

  mockAuthenticate.mockClear();
  t = await render(sheet({ ...entry, categoryId: 'food' }));
  await press(button(t, 'Edit'));
  expect(onEdit).toHaveBeenCalledTimes(2);
  expect(mockAuthenticate).not.toHaveBeenCalled();
});
