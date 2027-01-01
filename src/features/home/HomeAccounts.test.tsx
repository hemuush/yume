/** The live Home account list: order, currency, privacy, navigation and responsive layout. */
import { Text, StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

// Icons draw nothing here: their font load would update state after each test.
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@/components/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
let mockHideAmounts = true;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHideAmounts, toggleHideAmounts: jest.fn() }),
}));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));

import { PrimaryButton } from '@/components/PrimaryButton';
import { HomeAccounts } from './HomeAccounts';
import { theme } from '@/constants/theme';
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
  const add = jest.fn();
  const tree = render({ onAddAccount: add });
  expect(texts(tree)).toContain('Add your first account');
  act(() => tree.root.findByType(PrimaryButton).props.onPress());
  expect(tree.root.findByType(PrimaryButton).props.title).toBe('Add an account');
  expect(add).toHaveBeenCalledTimes(1);
});

it('keeps per-account currencies without inventing a combined total, and puts one with no balance last', () => {
  mockHideAmounts = false;
  const tree = render({
    currency: 'INR',
    accounts: [
      account('Empty', 'bank', 0),
      account('Foreign', 'wallet', 5000, 'USD'),
      account('Pot', 'savings', 999900),
      account('Card', 'credit_card', -2500),
    ],
  });
  const shown = texts(tree);
  expect(shown.filter((t) => ['Empty', 'Foreign', 'Pot', 'Card'].includes(t))).toEqual([
    'Foreign',
    'Card',
    'Pot',
    'Empty',
  ]);
  const copy = shown.join(' ');
  expect(copy).toContain('$50');
  expect(copy).toContain('₹9,999');
  // Dollars, a card and savings: none of them is everyday money in the default currency.
  expect(copy).not.toContain('in everyday accounts');
});

it('shows an account with no balance and still offers See all and Add account', () => {
  const onOpenAccounts = jest.fn();
  const add = jest.fn();
  const tree = render({ accounts: [account('Empty', 'bank', 0)], onOpenAccounts, onAddAccount: add });
  expect(texts(tree)).toContain('Empty');
  act(() =>
    tree.root
      .find((n) => n.props.accessibilityLabel === 'See all, Your accounts' && n.props.onPress)
      .props.onPress()
  );
  act(() =>
    tree.root.find((n) => n.props.onPress && n.props.accessibilityLabel === 'Add an account').props.onPress()
  );
  expect(onOpenAccounts).toHaveBeenCalledTimes(1);
  expect(add).toHaveBeenCalledTimes(1);
});

it('limits the list to eight accounts while leaving the full list reachable', () => {
  const tree = render({
    accounts: Array.from({ length: 10 }, (_, i) => account(`Bank ${i}`, 'bank', (i + 1) * 100)),
  });
  expect(texts(tree)).toContain('Bank 7');
  expect(texts(tree)).not.toContain('Bank 8');
  expect(
    tree.root.findAll((n) => n.props.onPress && n.props.accessibilityLabel === 'See all, Your accounts')
  ).not.toHaveLength(0);
});

it('groups spending and savings previews while keeping the complete account list reachable', () => {
  const onOpenAccounts = jest.fn();
  const tree = render({
    accounts: [
      account('Pot', 'savings', 999900),
      account('SBI', 'bank', 100000),
      account('Cash', 'cash', 20000),
      account('Wise', 'wallet', 10000, 'USD'),
    ],
    onOpenAccounts,
  });
  expect(texts(tree)).toEqual(expect.arrayContaining(['Your accounts', 'SBI', 'Cash']));
  expect(texts(tree)).toContain('Pot');
  expect(texts(tree)).toContain('Wise');
  act(() =>
    tree.root
      .find((n) => n.props.accessibilityLabel === 'See all, Your accounts' && n.props.onPress)
      .props.onPress()
  );
  expect(onOpenAccounts).toHaveBeenCalledTimes(1);
});
it('masks a savings-only preview and never invents an everyday balance', () => {
  const tree = render({ currency: 'INR', accounts: [account('Pot', 'savings', 999900)] });
  expect(texts(tree)).toContain('Pot');
  expect(texts(tree).join(' ')).not.toContain('9,999');
  expect(texts(tree).join(' ')).not.toContain('in everyday accounts');
});

it.each([
  [320, 1],
  [390, 1],
  [390, 1.5],
])('keeps every account in the list tappable at width %s and text scale %s', (width, fontScale) => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width, height: 800, fontScale, scale: 1 });
  try {
    const open = jest.fn();
    const tree = render({
      accounts: [account('First bank account', 'bank', 100), account('Cash', 'cash', 200)],
      onOpenAccount: open,
    });
    for (const name of ['First bank account', 'Cash'])
      act(() =>
        tree.root
          .find((n) => n.props.onPress && String(n.props.accessibilityLabel).startsWith(`${name},`))
          .props.onPress()
      );
    expect(open.mock.calls.map((call) => call[0].id)).toEqual(['First bank account', 'Cash']);
    act(() => tree.unmount());
  } finally {
    dimensions.mockRestore();
  }
});

it('lists accounts two to a row, and one at large text, the balance under the name', () => {
  const layout = (fontScale: number) => {
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 800, fontScale, scale: 1 });
    try {
      const tree = render({ accounts: [account('Bank', 'bank', 10_000)] });
      const balance = tree.root.findAllByType(Text).find((t) => t.props.children === '₹100')!;
      const align = StyleSheet.flatten(balance.props.style).textAlign;
      const grid = tree.root.findAll((n) => StyleSheet.flatten(n.props.style)?.width === '50%').length > 0;
      act(() => tree.unmount());
      return [align, grid];
    } finally {
      dimensions.mockRestore();
    }
  };
  expect(layout(1)).toEqual(['left', true]);
  expect(layout(1.5)).toEqual(['left', false]);
});

it('ends the list with Add account', () => {
  const add = jest.fn();
  const tree = render({ accounts: [account('Bank', 'bank', 100)], onAddAccount: add });
  act(() =>
    tree.root.find((n) => n.props.onPress && n.props.accessibilityLabel === 'Add an account').props.onPress()
  );
  expect(add).toHaveBeenCalledTimes(1);
});

it('stands each account on a tile of its own, with nothing drawn around it', () => {
  const tree = render({ accounts: [account('sbi', 'bank', 207_800)] });
  const tile = tree.root.find(
    (n) => String(n.props.accessibilityLabel).startsWith('sbi,') && n.props.onPress && n.props.style
  );
  const style = StyleSheet.flatten(tile.props.style);
  expect(style.backgroundColor).toBe(theme.colors.surface);
  expect(style.borderWidth).toBeUndefined();
  act(() => tree.unmount());
});

it('puts Add account beside an odd last account, and on a line of its own under full rows', () => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, fontScale: 1, scale: 1 });
  try {
    const width = (count: number) => {
      const tree = render({
        accounts: Array.from({ length: count }, (_, i) => account(`Bank ${i}`, 'bank', (i + 1) * 100)),
      });
      const add = tree.root.find((n) => n.props.onPress && n.props.accessibilityLabel === 'Add an account');
      let holder = add.parent;
      while (holder && StyleSheet.flatten(holder.props.style)?.width === undefined) holder = holder.parent;
      const found = StyleSheet.flatten(holder!.props.style).width;
      act(() => tree.unmount());
      return found;
    };
    expect(width(1)).toBe('50%');
    expect(width(2)).toBe('100%');
    expect(width(3)).toBe('50%');
  } finally {
    dimensions.mockRestore();
  }
});

it('says the account’s kind, which its badge draws, and keeps a masked balance out of the spoken label', () => {
  const fund = {
    ...account('Index fund', 'savings', 1_720_000),
    investment: { kind: 'mutual_fund', investedMinor: 1_500_000, takenOutMinor: 0, gainMinor: 220_000 },
  } as unknown as Account;
  const tree = render({ accounts: [fund], currency: 'INR' });
  expect(texts(tree)).toContain('Index fund');
  const tile = tree.root.find(
    (n) =>
      n.props.onPress &&
      typeof n.props.accessibilityLabel === 'string' &&
      n.props.accessibilityLabel.startsWith('Index fund,')
  );
  expect(tile.props.accessibilityLabel).toBe(
    'Index fund, Investment · mutual fund, Balance hidden. Open summary'
  );
  act(() => tree.unmount());
});

it('takes an overdrawn account off the everyday total', () => {
  mockHideAmounts = false;
  const tree = render({
    currency: 'INR',
    accounts: [account('Main', 'bank', 1_000_000), account('Overdrawn', 'bank', -350_000)],
  });
  expect(texts(tree).join(' ')).toContain('₹6,500 in everyday accounts');
});

it('gives an empty account a row after the funded ones', () => {
  mockHideAmounts = false;
  const tree = render({
    currency: 'INR',
    accounts: [account('Dust', 'bank', 44), account('Main', 'bank', 92_400)],
  });
  const copy = texts(tree).join(' ');
  expect(copy.indexOf('Dust')).toBeGreaterThan(copy.indexOf('Main'));
  expect(copy).toContain('₹924 in everyday accounts');
  expect(
    tree.root.findAll((node) => String(node.props.accessibilityLabel).startsWith('Main, Bank, ₹924')).length
  ).toBeGreaterThan(0);
});
