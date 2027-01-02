/**
 * Profile's "You" section: what is in the accounts, the tracked balance opening to a sum that adds up, the account
 * tiles, archived accounts folded away, and the links on. Totals that include savings are masked while hidden.
 */
import { create, act, ReactTestRenderer, type ReactTestRendererJSON } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
// Presses follow each other faster than a real double tap would be told apart.
jest.mock('@/lib/pushOnce', () => ({
  pushOnce: (href: string) => require('expo-router').router.push(href),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/db/ledger', () => ({
  listAccounts: jest.fn(async (includeArchived?: boolean) => [
    // ₹84,200.40 and ₹15,799.40 show as ₹84,200 and ₹15,799 — ₹99,999 together.
    {
      id: 'a1',
      name: 'Salary account',
      type: 'bank',
      currency: 'INR',
      currentBalanceMinor: 8420040,
      archived: false,
    },
    {
      id: 'a2',
      name: 'Rainy day',
      type: 'savings',
      currency: 'INR',
      currentBalanceMinor: 1579940,
      archived: false,
    },
    ...(includeArchived
      ? [
          {
            id: 'a3',
            name: 'Old wallet',
            type: 'wallet',
            currency: 'INR',
            currentBalanceMinor: 0,
            archived: true,
          },
        ]
      : []),
  ]),
  listCategories: jest.fn(async () => []),
}));
const mockLoans = jest.fn();
let mockHideAmounts = false;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHideAmounts, toggleHideAmounts: jest.fn() }),
}));
jest.mock('@/db/loans', () => ({ listLoans: () => mockLoans() }));
jest.mock('@/db/people', () => ({ listPeople: async () => [{ balanceMinor: 250000 }] }));
jest.mock('@/db/settings', () => ({
  ...jest.requireActual('@/db/settings'),
  getDefaultCurrency: async () => 'INR',
}));
// The account dialogs aren't under test here.
jest.mock('./AddAccountModal', () => ({ AddAccountModal: () => null }));
jest.mock('./AccountDetailModal', () => ({ AccountDetailModal: () => null }));
jest.mock('@/features/home/AccountSummarySheet', () => ({ AccountSummarySheet: () => null }));
jest.mock('@/features/transactions/TransactionDetailModal', () => ({ TransactionDetailModal: () => null }));

import { YouSection } from './YouSection';
import { router } from 'expo-router';

const homeLoan = (assetValueMinor: number | null) => ({
  id: 'l1',
  counterparty: 'Home loan',
  direction: 'borrowed',
  status: 'active',
  outstandingPrincipalMinor: 50000000,
  assetValueMinor,
});

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<YouSection />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0)); // let the load settle
  });
  return tree;
}

/** A node's text, nested Text (the big figure's ₹ in its own style) included. */
const flat = (c: unknown): string =>
  Array.isArray(c)
    ? c.map(flat).join('')
    : c && typeof c === 'object' && 'props' in c
      ? flat((c as { props: { children?: unknown } }).props.children)
      : c == null || typeof c === 'boolean'
        ? ''
        : String(c);
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((t) => flat(t.props.children));

/** Presses the first pressable whose own text (or accessibility label) is `label`. */
function press(tree: ReactTestRenderer, label: string) {
  const node = tree.root.find(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === label ||
        n.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === label))
  );
  act(() => node.props.onPress());
}

beforeEach(() => {
  jest.clearAllMocks();
  mockHideAmounts = false;
  mockLoans.mockResolvedValue([homeLoan(null)]);
});

// Loads React Native's lazily-required components once, up front, with a
// generous budget — on a cold run their first load can outlast one test's.
beforeAll(async () => {
  mockLoans.mockResolvedValue([]);
  await render();
}, 180000);

/** Opens the tracked-balance line to show the sum behind it. */
const openTracked = (tree: ReactTestRenderer) => press(tree, 'Tracked balance');

describe('Profile · You section', () => {
  it('opens account setup from the first-use explanation', async () => {
    const { listAccounts } = require('@/db/ledger');
    listAccounts.mockResolvedValueOnce([]);
    const tree = await render();
    expect(listAccounts).toHaveBeenCalledTimes(1);
    expect(listAccounts).toHaveBeenCalledWith(true);
    const { PrimaryButton } = require('@/components/PrimaryButton');
    const { AddAccountModal } = require('./AddAccountModal');
    try {
      const add = tree.root.findAllByType(PrimaryButton).find((n) => n.props.title === 'Add an account');
      expect(add).toBeDefined();
      act(() => add!.props.onPress());
      expect(tree.root.findByType(AddAccountModal).props.visible).toBe(true);
    } finally {
      act(() => tree.unmount());
    }
  });
  it('leads with what is in your accounts, and keeps the tracked balance to one line', async () => {
    const shown = texts(await render());
    // ₹99,999 − ₹5,00,000 + ₹2,500 = −₹3,97,501, built from the lines as shown.
    expect(shown).toEqual(
      expect.arrayContaining(['In your accounts', '₹99,999', '2 accounts', 'Tracked balance', '−₹3,97,501'])
    );
    expect(shown).not.toContain('Loans');
  });

  it('spells the tracked balance out as a sum whose lines add up once opened', async () => {
    const tree = await render();
    openTracked(tree);
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        'Your accounts',
        '+₹99,999',
        'Loans',
        '−₹5,00,000',
        'Friends & family',
        '+₹2,500',
      ])
    );
  });

  it('shows each account as Home’s tile, its name over its balance, and says its type in words', async () => {
    const tree = await render();
    const shown = texts(tree);
    expect(shown).toEqual(
      expect.arrayContaining(['Accounts', 'Salary account', '₹84,200', 'Rainy day', '₹15,799'])
    );
    const spoken = tree.root.findAll((n) =>
      String(n.props.accessibilityLabel).startsWith('Salary account, Bank')
    );
    expect(spoken.length).toBeGreaterThan(0);
    // The accounts total is shown once, in the card, not again as a footer or a group subtotal.
    expect(shown.some((t) => t.startsWith('Account balance'))).toBe(false);
    expect(shown.some((t) => t.startsWith('Bank ·'))).toBe(false);
  });

  it('switches between the same accounts without changing the balance', async () => {
    const tree = await render();
    const before = texts(tree);
    press(tree, 'Show compact account list');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Salary account', 'Rainy day', '₹99,999']));
    press(tree, 'Show account tiles');
    expect(texts(tree)).toEqual(before);
    act(() => tree.unmount());
  });

  it('leaves the screens Home opens to Home', async () => {
    const shown = texts(await render());
    for (const repeated of ['Entries', 'Active loan', 'Friend']) expect(shown).not.toContain(repeated);
  });

  it('opens an account’s summary from its tile, as Home does, and the edit form from there', async () => {
    const tree = await render();
    const { AccountSummarySheet } = require('@/features/home/AccountSummarySheet');
    const { AccountDetailModal } = require('./AccountDetailModal');
    const tile = tree.root.find(
      (n) =>
        typeof n.props.onPress === 'function' &&
        String(n.props.accessibilityLabel).startsWith('Salary account,')
    );
    act(() => tile.props.onPress());
    const summary = () => tree.root.findByType(AccountSummarySheet).props;
    expect(summary().account?.id).toBe('a1');
    expect(tree.root.findByType(AccountDetailModal).props.account).toBeNull();
    act(() => summary().onEdit(summary().account));
    expect(summary().account).toBeNull();
    expect(tree.root.findByType(AccountDetailModal).props.account?.id).toBe('a1');
    act(() => tree.unmount());
  });

  it('says why the balance runs negative when a loan’s asset isn’t tracked, and links to Loans', async () => {
    const tree = await render();
    expect(texts(tree).some((t) => t.startsWith('Loans count only as money owed'))).toBe(false);
    openTracked(tree);
    const hint = texts(tree).find((t) => t.startsWith('Loans count only as money owed'));
    expect(hint).toBeDefined();
    press(tree, hint!);
    expect(router.push).toHaveBeenCalledWith('/loans');
  });

  it('explains equity instead once every loan has its asset value', async () => {
    mockLoans.mockResolvedValue([homeLoan(80000000)]);
    const tree = await render();
    openTracked(tree);
    const shown = texts(tree);
    expect(shown).toContain('A loan with an asset value counts that value, less what you owe.');
    expect(shown.some((t) => t.startsWith('Loans count only as money owed'))).toBe(false);
    expect(shown).toEqual(expect.arrayContaining(['+₹3,00,000', '₹4,02,499'])); // ₹8,00,000 home − ₹5,00,000 owed
  });

  it('leaves the loans line out when there are no loans', async () => {
    mockLoans.mockResolvedValue([]);
    const tree = await render();
    openTracked(tree);
    const shown = texts(tree);
    expect(shown).not.toContain('Loans');
    expect(shown).toContain('₹1,02,499'); // ₹99,999 + ₹2,500
  });

  it('says how the money is split between the accounts, but not while amounts are hidden', async () => {
    const split = (tree: ReactTestRenderer) =>
      tree.root
        .findAll((n) => typeof n.type === 'string' && /^Where it sits/.test(n.props.accessibilityLabel ?? ''))
        .map((n) => n.props.accessibilityLabel);
    expect(split(await render())).toEqual(['Where it sits: Salary account 84%, Rainy day 16%']);
    mockHideAmounts = true;
    expect(split(await render())).toEqual([]);
  });

  it.each([false, true])('masks every savings total (compact list: %s)', async (compact) => {
    mockHideAmounts = true;
    const tree = await render();
    if (compact) press(tree, 'Show compact account list');
    openTracked(tree);
    const shown = texts(tree);
    // Savings row, Savings subtotal, hero, tracked balance and the accounts line are all masked…
    expect(shown.filter((t) => t === '₹••••').length).toBeGreaterThanOrEqual(5);
    expect(shown).toContain('2 accounts · savings hidden');
    for (const leak of ['₹99,999', '+₹99,999', '₹15,799', '−₹3,97,501']) expect(shown).not.toContain(leak);
    // …while the bank account, the loan and the friend are not.
    expect(shown).toEqual(expect.arrayContaining(['₹84,200', '−₹5,00,000', '+₹2,500']));
  });

  it('folds archived accounts into one row that opens to show them', async () => {
    const tree = await render();
    expect(texts(tree)).toEqual(expect.arrayContaining(['Archived accounts', '1 account']));
    expect(texts(tree)).not.toContain('Old wallet');
    press(tree, 'Archived accounts');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Old wallet', 'Wallet · archived']));
  });

  it('no longer repeats what now lives on Plan', async () => {
    const shown = texts(await render());
    for (const gone of [
      'Budgets',
      'Savings goals',
      'Scheduled',
      'What if?',
      'Suu’s garden — see what’s grown',
    ]) {
      expect(shown).not.toContain(gone);
    }
  });
});

describe('tileOrder', () => {
  const { tileOrder } = require('./AccountTiles');
  const acc = (id: string, currentBalanceMinor: number) => ({ id, currentBalanceMinor }) as never;
  it('puts accounts holding something first and the empty ones after, each keeping its own order', () => {
    const order = tileOrder([acc('a', 0), acc('b', 5000), acc('c', 0), acc('d', -2000)]).map(
      (x: { id: string }) => x.id
    );
    expect(order).toEqual(['b', 'd', 'a', 'c']);
  });

  it('keeps masked savings tiles in the same order regardless of balance', () => {
    const savings = (id: string, currentBalanceMinor: number) =>
      ({ id, type: 'savings', currentBalanceMinor }) as never;
    expect(
      tileOrder([savings('first', 0), savings('second', -2000)], true).map((x: { id: string }) => x.id)
    ).toEqual(['first', 'second']);
  });
});

describe('AccountTiles columns', () => {
  const { AccountTiles } = require('./AccountTiles');
  const accounts = ['a', 'b', 'c'].map(
    (id) =>
      ({
        id,
        name: `Account ${id}`,
        type: 'bank',
        currency: 'INR',
        currentBalanceMinor: 1000,
        archived: false,
      }) as never
  );
  const fullWidthAt = (width: number, fontScale: number) => {
    const dims = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width, height: 800, scale: 3, fontScale });
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<AccountTiles accounts={accounts} onPress={jest.fn()} />);
    });
    // Each tile sits in a cell of a wrapping grid: a cell as wide as the grid is a row of its own.
    const cells = (tree.toJSON() as ReactTestRendererJSON).children as ReactTestRendererJSON[];
    const count = cells.filter(
      (cell) => require('react-native').StyleSheet.flatten(cell.props.style).flexBasis === '100%'
    ).length;
    act(() => tree.unmount());
    dims.mockRestore();
    return count;
  };
  it('puts two tiles in a row, and one at large text or on a narrow screen', () => {
    // Three accounts: a pair, then the odd one as a row of its own.
    expect(fullWidthAt(390, 1)).toBe(1);
    expect(fullWidthAt(390, 1.5)).toBe(3);
    expect(fullWidthAt(320, 1)).toBe(3);
  });
});
