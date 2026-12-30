/** Restoring an entry whose account or category is gone: it asks only for what is missing, and offers only what fits. */
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/CategoryPicker', () => ({ CategoryPicker: () => null }));

import { RestoreElsewhereSheet } from './RestoreElsewhereSheet';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { DeletedEntry } from '@/db/recentlyDeleted';
import type { Account, Category } from '@/types';

const account = (id: string, type: Account['type'] = 'bank', over: Partial<Account> = {}) =>
  ({ id, name: id, type, currency: 'INR', archived: false, ...over }) as Account;
const accounts = [
  account('bank'),
  account('cash', 'cash'),
  account('rainy', 'savings'),
  account('old', 'bank', { archived: true }),
  account('usd', 'bank', { currency: 'USD' }),
];
const category = (id: string, kind: Category['kind'], archived = false) =>
  ({ id, name: id, kind, archived }) as Category;
const categories = [
  category('food', 'expense'),
  category('gone', 'expense', true),
  category('salary', 'income'),
];
const entry = (over: Partial<DeletedEntry>, needs: Partial<DeletedEntry['needs']>) =>
  ({
    id: 't1',
    type: 'expense',
    accountId: 'missing',
    toAccountId: null,
    categoryId: 'food',
    isRefund: false,
    blockedReason: 'Its account no longer exists',
    ...over,
    needs: { account: false, toAccount: false, category: false, ...needs },
  }) as DeletedEntry;

let tree: ReactTestRenderer;
const onRestore = jest.fn(async (..._a: unknown[]) => {});
const render = (e: DeletedEntry, list = accounts) =>
  act(async () => {
    tree = create(
      <RestoreElsewhereSheet
        entry={e}
        accounts={list}
        categories={categories}
        onClose={jest.fn()}
        onRestore={onRestore}
      />
    );
  });
const chips = () => tree.root.findAllByType(Chip).map((c) => c.props.label);
const pick = (label: string, at = 0) =>
  act(async () =>
    tree.root
      .findAllByType(Chip)
      .filter((c) => c.props.label === label)
      [at].props.onPress()
  );
const button = () => tree.root.findByType(PrimaryButton).props;
const said = () =>
  tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(Infinity).join(''))
    .join(' | ');
beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => tree.unmount()));

it('asks only for the account when only that is gone, leaving out savings and archived ones', async () => {
  await render(entry({}, { account: true }));
  expect(said()).toContain('Its account no longer exists. Pick what to use instead');
  expect(chips()).toEqual(['bank', 'cash', 'usd']);
  expect(tree.root.findAllByType(CategoryPicker)).toHaveLength(0);
  expect(button().disabled).toBe(true);
  await pick('cash');
  await act(async () => button().onPress());
  expect(onRestore).toHaveBeenCalledWith({ accountId: 'cash' });
});

it.each([
  ['spending', {}, ['food']],
  ['income', { type: 'income' as const }, ['salary']],
  ['a refund, filed under spending', { type: 'income' as const, isRefund: true }, ['food']],
])('offers categories that fit %s', async (_what, over, ids) => {
  await render(entry({ accountId: 'bank', ...over }, { category: true }));
  const picker = tree.root.findByType(CategoryPicker);
  expect(picker.props.categories.map((c: Category) => c.id)).toEqual(ids);
  act(() => picker.props.onSelect(ids[0]));
  await act(async () => button().onPress());
  expect(onRestore).toHaveBeenCalledWith({ categoryId: ids[0] });
});

it('offers a transfer’s other side in the currency of the one still there, never that account itself', async () => {
  await render(entry({ type: 'transfer', accountId: 'bank', toAccountId: 'missing' }, { toAccount: true }));
  expect(chips()).toEqual(['cash', 'rainy']);
});

it('doesn’t let both sides of a transfer be the same account', async () => {
  await render(entry({ type: 'transfer', toAccountId: 'missing2' }, { account: true, toAccount: true }));
  await pick('bank');
  expect(chips().filter((l) => l === 'bank')).toHaveLength(1);
  expect(button().disabled).toBe(true);
  await pick('cash', 1);
  expect(button().disabled).toBe(false);
});

it('says so when no account can take it', async () => {
  await render(entry({}, { account: true }), [account('rainy', 'savings')]);
  expect(chips()).toEqual([]);
  expect(said()).toContain('No account can take it.');
  expect(button().disabled).toBe(true);
});

it('shows why a restore failed and can be tried again', async () => {
  onRestore.mockRejectedValueOnce(new Error('disk full'));
  await render(entry({}, { account: true }));
  await pick('bank');
  await act(async () => button().onPress());
  expect(said()).toContain('disk full');
  expect(button()).toMatchObject({ title: 'Restore', disabled: false });
  await act(async () => button().onPress());
  expect(onRestore).toHaveBeenCalledTimes(2);
});
