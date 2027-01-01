import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from '@/components/Text';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { readWishlist } from './wishlistData';
import { Wishlist } from './Wishlist';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: false, toggleHideAmounts: jest.fn() }),
}));
jest.mock('./wishlistData', () => ({ readWishlist: jest.fn() }));
jest.mock('./WishSheet', () => ({ WishSheet: () => null }));
jest.mock('./WishOrder', () => ({ WishOrder: () => null }));
jest.mock('@/hooks/useScreenLoad', () => ({ useScreenLoad: jest.fn() }));

const wish = { id: 'w1', name: 'Desk', price: 50000, reserved: 0, priority: 'normal', status: 'idea' };
const data = {
  hasItems: true,
  active: [wish],
  groups: { ready: [], saving: [], idea: [wish], purchased: [], removed: [] },
  total: 50000,
  saved: 0,
  canArrange: false,
  allocations: new Map(),
  shortfall: 0,
  underfunded: new Set(),
  accounts: [],
  categories: [],
} as unknown as Awaited<ReturnType<typeof readWishlist>>;

const element = <Wishlist adding={false} onDrag={jest.fn()} closeAdd={jest.fn()} onAdd={jest.fn()} />;
const words = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().join(''))
    .join(' | ');

it('keeps the wishes on screen when a refresh fails, and only replaces the page when none were read', async () => {
  let load!: () => Promise<void>;
  const status = { loaded: true, hasData: true, loadError: null as string | null, reload: jest.fn() };
  jest.mocked(useScreenLoad).mockImplementation((fn) => {
    load = fn;
    return status;
  });
  jest.mocked(readWishlist).mockResolvedValue(data);
  status.loadError = 'disk busy';
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(element);
  });
  expect(words(tree)).toContain('Couldn’t load your wishlist');
  await act(async () => load());
  expect(words(tree)).toContain('Desk');
  // Nothing set aside, dated or urgent: the label ends at the price.
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Open Desk, ₹500').length).toBeGreaterThan(
    0
  );
  expect(words(tree)).toContain('Couldn’t refresh your wishlist | disk busy');
});
