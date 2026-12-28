/** The wish sheet: what was typed on any of its pages is asked about before it goes, and a link that can't open says so. */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { showAlert } from '@/components/AppDialog';
import type { Wish } from '@/db/wishlist';
import { WishBuyForm } from './WishBuyForm';
import { WishDetails } from './WishPages';
import { WishSheet } from './WishSheet';
import type { WishData } from './wishlistData';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children }: { children: React.ReactNode }) =>
    require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('@/db/wishlist', () => ({ MatchingExpense: class extends Error {} }));
jest.mock('@/db/settings', () => ({ getNotificationPrefs: jest.fn(), getCachedCurrency: () => 'INR' }));
jest.mock('@/lib/notifications', () => ({ rebuildFailed: () => false }));
jest.mock('./WishBuyForm', () => ({ WishBuyForm: () => null }));
jest.mock('./WishEditForm', () => ({ WishEditForm: () => null }));
jest.mock('./ExpensePicker', () => ({ ExpensePicker: () => null }));
jest.mock('./Prices', () => ({ Prices: () => null }));

import { ModalSheet } from '@/components/ModalSheet';

const wish = { id: 'w1', name: 'Desk', price: 50000, reserved: 0, url: 'not a link' } as unknown as Wish;
const data = {
  accounts: [],
  categories: [],
  allocations: new Map(),
  underfunded: new Set(),
} as unknown as WishData;

function open() {
  const close = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<WishSheet item={wish} data={data} close={close} onChanged={jest.fn()} />);
  });
  const back = () => act(() => tree.root.findByType(ModalSheet).props.onClose());
  const page = (name: 'buy') => act(() => tree.root.findByType(WishDetails).props.onPage(name));
  return { tree, close, back, page };
}

beforeEach(() => jest.mocked(showAlert).mockClear());

it('asks before dropping a purchase that was typed, as it does for the wish itself', () => {
  const { tree, close, back, page } = open();
  page('buy');
  act(() => tree.root.findByType(WishBuyForm).props.onChange({ actual: '450' }));
  back();
  back();
  expect(close).not.toHaveBeenCalled();
  expect(showAlert).toHaveBeenCalledWith(
    'Discard what you’ve entered?',
    expect.anything(),
    expect.anything()
  );
  act(() => tree.unmount());
});

it('closes at once when the purchase page was only looked at', () => {
  const { tree, close, back, page } = open();
  page('buy');
  back();
  back();
  expect(close).toHaveBeenCalledTimes(1);
  expect(showAlert).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('says so when a stored link is not one it can open', () => {
  const { tree } = open();
  act(() => tree.root.findAll((n) => n.props.title === 'Open product link')[0].props.onPress());
  const shown = tree.root.findByType(ModalSheet).props.footer.props.children[0].props.message;
  expect(shown).toBe('Couldn’t open this link.');
  act(() => tree.unmount());
});
