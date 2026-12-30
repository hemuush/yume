/** The bar under Activity while selecting: what it can do with what is ticked, what it asks, and its one Undo. */
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

const mockCategory = jest.fn(async (..._a: unknown[]) => undefined as unknown);
const mockAccount = jest.fn(async (..._a: unknown[]) => undefined as unknown);
const mockDelete = jest.fn(async (..._a: unknown[]) => undefined as unknown);
const mockUndo = jest.fn(async (..._a: unknown[]) => {});
jest.mock('@/db/bulkEntries', () => ({
  moveEntriesToCategory: (...a: unknown[]) => mockCategory(...a),
  moveEntriesToAccount: (...a: unknown[]) => mockAccount(...a),
  deleteEntries: (...a: unknown[]) => mockDelete(...a),
  undoBulkChange: (...a: unknown[]) => mockUndo(...a),
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), confirm: jest.fn(), warn: jest.fn() } }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/CategoryPicker', () => ({ CategoryPicker: () => null }));

import { showAlert } from '@/components/AppDialog';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SheetTabs } from '@/components/SheetTabs';
import type { Account, Category, Transaction } from '@/types';
import { SELECTION_BAR_SPACE, SelectionBar } from './SelectionBar';

const tx = (id: string, over: Partial<Transaction> = {}) => ({ id, type: 'expense', ...over }) as Transaction;
const accounts = [
  { id: 'bank', name: 'Bank', type: 'bank', currency: 'INR', archived: false },
  { id: 'rainy', name: 'Rainy day', type: 'savings', currency: 'INR', archived: false },
  { id: 'old', name: 'Old', type: 'bank', currency: 'INR', archived: true },
] as Account[];
const categories = [
  { id: 'food', name: 'Food', kind: 'expense', archived: false },
  { id: 'gone', name: 'Gone', kind: 'expense', archived: true },
  { id: 'salary', name: 'Salary', kind: 'income', archived: false },
] as Category[];

let tree: ReactTestRenderer;
const onDone = jest.fn();
const onHeight = jest.fn();
const render = (selected: Transaction[], over: object = {}) =>
  act(async () => {
    tree = create(
      <SelectionBar
        selected={selected}
        allTicked={false}
        onToggleAll={jest.fn()}
        onDone={onDone}
        onHeight={onHeight}
        accounts={accounts}
        categories={categories}
        bottom={90}
        {...over}
      />
    );
  });
const button = (label: string) =>
  tree.root.find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function').props;
const move = () => tree.root.findByType(PrimaryButton).props;
const said = () =>
  tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(Infinity).join(''))
    .join(' | ');
const lastAlert = () => (showAlert as jest.Mock).mock.calls.at(-1)!;
beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => tree.unmount()));

it('has nothing to do with nothing ticked, and says how many are', async () => {
  await render([]);
  for (const label of ['Category, 0 entries', 'Account, 0 entries', 'Delete, 0 entries'])
    expect(button(label)).toMatchObject({ disabled: true, accessibilityState: { disabled: true } });
  expect(button('0 selected. Select all on the list')).toBeTruthy();
  act(() => tree.unmount());
  await render([tx('a')], { allTicked: true });
  expect(button('1 selected. Clear all')).toBeTruthy();
  expect(button('Delete, 1 entry').disabled).toBe(false);
});

it('moves to a category picked, leaves selecting, and names what was left with one Undo', async () => {
  const undo = { kind: 'move' };
  mockCategory.mockResolvedValueOnce({ changed: 2, skipped: { loan: 1 }, undo });
  await render([tx('a'), tx('b'), tx('c')]);
  act(() => button('Category, 3 entries').onPress());
  expect(tree.root.findByType(ModalSheet).props).toMatchObject({
    title: 'Move to category',
    subtitle: '3 entries',
  });
  const picker = tree.root.findByType(CategoryPicker).props;
  expect(picker.categories.map((c: Category) => c.id)).toEqual(['food']);
  expect(move().disabled).toBe(true);
  act(() => picker.onSelect('food'));
  await act(async () => {
    void move().onPress();
    move().onPress();
  });
  expect(mockCategory).toHaveBeenCalledTimes(1);
  expect(mockCategory).toHaveBeenCalledWith(['a', 'b', 'c'], 'food');
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByType(ModalSheet)).toHaveLength(0);
  expect(mockShowUndo).toHaveBeenCalledWith(
    'Moved 2 entries to Food. Left as is: 1 on a loan.',
    expect.any(Function)
  );
  await act(async () => mockShowUndo.mock.calls[0][1]());
  expect(mockUndo).toHaveBeenCalledWith(undo);
});

it('asks which kind only when both are ticked, and a refund counts as spending', async () => {
  await render([tx('a', { type: 'income' }), tx('b', { type: 'income', isRefund: true })]);
  act(() => button('Category, 2 entries').onPress());
  act(() => tree.root.findByType(SheetTabs).props.onChange('income'));
  expect(tree.root.findByType(CategoryPicker).props.categories.map((c: Category) => c.id)).toEqual([
    'salary',
  ]);
  act(() => tree.unmount());
  await render([tx('a', { type: 'income' })]);
  act(() => button('Category, 1 entry').onPress());
  expect(tree.root.findAllByType(SheetTabs)).toHaveLength(0);
  expect(tree.root.findByType(CategoryPicker).props.categories.map((c: Category) => c.id)).toEqual([
    'salary',
  ]);
});

it('offers accounts in use that can be spent from, and keeps the sheet when the move fails', async () => {
  mockAccount.mockRejectedValueOnce(new Error('disk full'));
  await render([tx('a')]);
  act(() => button('Account, 1 entry').onPress());
  expect(tree.root.findAllByType(Chip).map((c) => c.props.label)).toEqual(['Bank']);
  act(() => tree.root.findByType(Chip).props.onPress());
  await act(async () => move().onPress());
  expect(said()).toContain('disk full');
  expect(onDone).not.toHaveBeenCalled();
  expect(move()).toMatchObject({ title: 'Move', disabled: false });
});

it('leaves out an account in a currency none of the ticked entries is in', async () => {
  const dollars = { id: 'usd', name: 'Dollars', type: 'bank', currency: 'USD', archived: false } as Account;
  await render([tx('a', { accountId: 'bank' })], { accounts: [...accounts, dollars] });
  act(() => button('Account, 1 entry').onPress());
  expect(tree.root.findAllByType(Chip).map((c) => c.props.label)).toEqual(['Bank']);
  act(() => tree.unmount());
  await render([tx('a', { accountId: 'bank' }), tx('b', { accountId: 'usd' })], {
    accounts: [...accounts, dollars],
  });
  act(() => button('Account, 2 entries').onPress());
  expect(tree.root.findAllByType(Chip).map((c) => c.props.label)).toEqual(['Bank', 'Dollars']);
});

it('says so when there is no account to move to', async () => {
  await render([tx('a')], { accounts: [accounts[1]] });
  act(() => button('Account, 1 entry').onPress());
  expect(said()).toContain('No account can take them.');
  expect(move().disabled).toBe(true);
});

it('asks before deleting, and says why when nothing could be', async () => {
  mockDelete.mockResolvedValueOnce({ changed: 0, skipped: { person: 1 }, undo: {} });
  await render([tx('a')]);
  act(() => button('Delete, 1 entry').onPress());
  expect(lastAlert()[0]).toBe('Delete 1 entry?');
  expect(mockDelete).not.toHaveBeenCalled();
  await act(async () => lastAlert()[2][1].onPress());
  expect(lastAlert()).toEqual(['Nothing changed', 'Left as is: 1 in Friends & family.']);
  expect(onDone).not.toHaveBeenCalled();
  expect(mockShowUndo).not.toHaveBeenCalled();
});

it('tells the list how much room to leave once large text wraps it onto two rows', async () => {
  await render([tx('a')]);
  const bar = tree.root.findAll(
    (n) => typeof n.props.onLayout === 'function' && StyleSheet.flatten(n.props.style)?.bottom === 90
  )[0];
  act(() => bar.props.onLayout({ nativeEvent: { layout: { height: 52 } } }));
  expect(onHeight).toHaveBeenLastCalledWith(SELECTION_BAR_SPACE);
  act(() => bar.props.onLayout({ nativeEvent: { layout: { height: 104 } } }));
  expect(onHeight).toHaveBeenLastCalledWith(116);
});
