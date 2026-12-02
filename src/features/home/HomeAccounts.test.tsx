/** Home's accounts line: the in-hand total, the count, privacy, and the first-account card. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

// Icons draw nothing here: their font load would update state after each test.
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
let mockHideAmounts = true;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHideAmounts, toggleHideAmounts: jest.fn() }),
}));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));

import { HomeAccounts } from './HomeAccounts';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import type { Account } from '@/types';

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) =>
    [t.props.children]
      .flat(Infinity)
      .filter((c) => typeof c === 'string')
      .join('')
  );
const account = (id: string, type: Account['type'], balance: number, currency = 'INR'): Account =>
  ({ id, name: id, type, currency, currentBalanceMinor: balance }) as Account;

function render(over: Partial<React.ComponentProps<typeof HomeAccounts>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <HomeAccounts
        accounts={[]}
        onOpenAccounts={jest.fn()}
        onOpenAccount={jest.fn()}
        onAddAccount={jest.fn()}
        {...over}
      />
    );
  });
  return r;
}

afterEach(() => {
  mockHideAmounts = true;
});

it('offers a direct action to add the first account', () => {
  const onAddAccount = jest.fn();
  const r = render({ onAddAccount });
  expect(texts(r)).toContain('A fresh start');
  act(() => r.root.findByProps({ accessibilityLabel: 'Add an account' }).props.onPress());
  expect(onAddAccount).toHaveBeenCalled();
});

it('says what is in hand across bank, cash and wallet in the default currency, and how many accounts there are', () => {
  const r = render({
    currency: 'INR',
    accounts: [
      account('HDFC', 'bank', 9_421_000),
      account('Cash', 'cash', 433_000),
      account('Paytm', 'wallet', 3_000_000),
      // Savings, a card and another currency never join the in-hand figure, but are counted as accounts.
      account('Emergency', 'savings', 24_000_000),
      account('Card', 'credit_card', -825_000),
      account('Wise', 'bank', 50_000, 'USD'),
    ],
  });
  const line = r.root.findAll(
    (n) => n.props.accessibilityState?.expanded !== undefined && n.props.onPress
  )[0];
  expect(line.props.accessibilityLabel).toBe('₹1,28,540 in hand across 6 accounts. Show accounts');
  expect(texts(r).join(' ')).toContain('₹1,28,540');
});

it('treats a balance of a few paise as empty, and never invents an in-hand figure from savings alone', () => {
  const r = render({
    currency: 'INR',
    accounts: [account('Dust', 'bank', 40), account('Emergency', 'savings', 900_000)],
  });
  expect(
    r.root.findAll((n) => n.props.accessibilityState?.expanded !== undefined && n.props.onPress)[0].props
      .accessibilityLabel
  ).toBe('2 accounts. Show accounts');
  expect(texts(r).join(' ')).not.toMatch(/₹/);
});

it('opens the account tiles in place, each opening its summary, with Manage accounts for the rest', () => {
  const onOpenAccounts = jest.fn();
  const onOpenAccount = jest.fn();
  const many = Array.from({ length: 50 }, (_, i) => account(`A${i}`, 'bank', 10_000 + i));
  const r = render({ currency: 'INR', accounts: many, onOpenAccounts, onOpenAccount });
  const line = () =>
    r.root.findAll((n) => n.props.accessibilityState?.expanded !== undefined && n.props.onPress)[0];
  // Four marks on the closed line, however many accounts there are.
  expect(r.root.findAllByType(CategoryGlyph)).toHaveLength(4);
  expect(line().props.accessibilityLabel).toContain('50 accounts');
  expect(line().props.accessibilityState).toEqual({ expanded: false });
  act(() => line().props.onPress());
  expect(line().props.accessibilityState).toEqual({ expanded: true });
  act(() =>
    r.root
      .findAll((n) => String(n.props.accessibilityLabel).startsWith('A0, ') && n.props.onPress)[0]
      .props.onPress()
  );
  expect(onOpenAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 'A0' }));
  act(() =>
    r.root
      .findAll((n) => n.props.accessibilityLabel === 'Manage accounts' && n.props.onPress)[0]
      .props.onPress()
  );
  expect(onOpenAccounts).toHaveBeenCalled();
  act(() => line().props.onPress());
  expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Manage accounts')).toHaveLength(0);
});

it('says one account, not one accounts', () => {
  const r = render({ currency: 'INR', accounts: [account('HDFC', 'bank', 100_00)] });
  expect(
    r.root.findAll((n) => n.props.accessibilityState?.expanded !== undefined && n.props.onPress)[0].props
      .accessibilityLabel
  ).toBe('₹100 in hand across 1 account. Show accounts');
});
