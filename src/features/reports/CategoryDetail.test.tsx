/** A category's months and entries inside Reports' breakdown sheet. */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { CategoryDetail } from './CategoryDetail';

const mockHide = { current: false };
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHide.current }),
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('@/db/reports', () => ({
  getCategoryOverview: async () => ({ months: [{ month: '2026-10', totalMinor: 300 }] }),
  usualMonthly: () => null,
}));
jest.mock('@/db/settings', () => ({
  ...jest.requireActual('@/db/settings'),
  getDefaultCurrency: async () => 'INR',
}));
const mockEntries = Array.from({ length: 8 }, (_, i) => ({
  id: `t${i}`,
  accountId: 'bank',
  type: 'expense',
  date: `2026-10-${String(10 - i).padStart(2, '0')}`,
  note: `entry ${i}`,
  amountMinor: (i + 1) * 100,
}));
const mockSensitive = { current: false };
jest.mock('@/db/ledger', () => ({
  listTransactions: async () => mockEntries,
  listAccounts: async () => [{ id: 'bank', name: 'Everyday' }],
  listCategories: async () => [{ id: 'food', parentId: null, isSensitive: mockSensitive.current }],
}));

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
const open = jest.fn();
let tree: ReactTestRenderer;
async function render() {
  await act(async () => {
    tree = create(
      <CategoryDetail
        categoryId="food"
        name="Food"
        kind="expense"
        color="#FF9E7D"
        range={{ start: '2026-10-01', end: '2026-10-31' }}
        version={1}
        onOpenEntry={open}
        onLeave={() => {}}
      />
    );
  });
}
afterEach(() => {
  act(() => tree.unmount());
  mockHide.current = false;
  mockSensitive.current = false;
});

it('lists the newest entries, or the biggest, and opens one', async () => {
  await render();
  expect(texts(tree)).toEqual(expect.arrayContaining(['8 entries', 'entry 0', 'All 8 in Activity ›']));
  expect(texts(tree)).not.toContain('entry 7');
  const press = (label: string) =>
    tree.root
      .findAll((n) => typeof n.props.onPress === 'function')
      .find((n) => n.findAllByType(Text).some((t) => t.props.children === label))!;
  await act(async () => press('Biggest').props.onPress());
  expect(texts(tree)).toContain('entry 7');
  await act(async () => press('entry 7').props.onPress());
  expect(open).toHaveBeenCalledWith(mockEntries[7]);
});

it('shows nothing of a private category while amounts are hidden', async () => {
  mockHide.current = true;
  mockSensitive.current = true;
  await render();
  expect(texts(tree)).toEqual([]);
});
