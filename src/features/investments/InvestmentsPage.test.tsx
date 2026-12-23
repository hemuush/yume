/**
 * The Investments page: totals and holdings from the accounts, the gain and yearly rate, the next step, a holding
 * opened in place, SIPs, the actions (Invest opens Add into the holding; Add a SIP opens the recurring sheet
 * prefilled) and hidden amounts.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(60000);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: require('react').createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockPush = jest.fn();
const mockFocusCallbacks = new Set<() => (() => void) | void>();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), navigate: jest.fn() },
  useFocusEffect: (cb: () => (() => void) | void) =>
    require('react').useEffect(() => {
      const cleanup = cb();
      mockFocusCallbacks.add(cb);
      return () => {
        mockFocusCallbacks.delete(cb);
        if (typeof cleanup === 'function') cleanup();
      };
    }, [cb]),
}));
jest.mock('@/components/AppHeader', () => ({ HeaderUserButton: () => null }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8', onAccent: '#12130F' }),
}));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
// Heavy sheets are covered on their own; here only whether they are asked for.
jest.mock('@/features/home/AccountSummarySheet', () => ({
  AccountSummarySheet: (p: { account: unknown }) =>
    require('react').createElement(
      require('react-native').Text,
      { testID: 'summary' },
      p.account ? 'summary-open' : ''
    ),
}));
jest.mock('@/features/profile/AccountDetailModal', () => ({
  AccountDetailModal: (p: { account: { id: string } | null }) =>
    require('react').createElement(
      require('react-native').Text,
      { testID: 'editing' },
      p.account ? `edit-${p.account.id}` : ''
    ),
}));
jest.mock('@/features/profile/AddAccountModal', () => ({
  AddAccountModal: (p: { visible: boolean; initialChoice?: string }) =>
    require('react').createElement(
      require('react-native').Text,
      { testID: 'add-account' },
      p.visible ? `add-${p.initialChoice}` : ''
    ),
}));
const mockRule = jest.fn();
jest.mock('@/features/recurring/RuleModal', () => ({
  RuleModal: (p: { visible: boolean; editing: unknown; prefill: unknown }) => {
    if (p.visible) mockRule(p.editing, p.prefill);
    return null;
  },
}));
const mockValue = jest.fn();
jest.mock('@/features/investments/UpdateValueSheet', () => ({
  UpdateValueSheet: (p: { account: { id: string }; valuation: { id: string } | null }) => {
    mockValue(p.account.id, p.valuation?.id ?? null);
    return null;
  },
}));
const mockValuations = jest.fn();
jest.mock('@/db/valuations', () => ({ listValuations: (id: string) => mockValuations(id) }));
jest.mock('@/features/investments/UpdateValuesSheet', () => ({
  UpdateValuesSheet: (p: { visible: boolean }) =>
    require('react').createElement(
      require('react-native').Text,
      { testID: 'updating' },
      p.visible ? 'updating' : ''
    ),
}));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: () => null,
  SheetLink: () => null,
  SheetFooter: () => null,
}));
jest.mock('@/features/investments/HoldingPickerSheet', () => ({ HoldingPickerSheet: () => null }));
jest.mock('@/db/settings', () => ({ getDefaultCurrency: async () => 'INR' }));
const mockAccounts = jest.fn();
jest.mock('@/db/ledger', () => ({
  listAccounts: () => mockAccounts(),
  listCategories: async () => [],
}));
const mockRules = jest.fn();
jest.mock('@/db/recurring', () => ({ listRecurringRules: () => mockRules() }));
const mockHistory = jest.fn();
jest.mock('@/db/investmentHistory', () => ({ listInvestmentHistory: () => mockHistory() }));

import InvestmentsScreen from '@/features/investments/InvestmentsWorkspace';
import type { Account, RecurringRule } from '@/types';
import { formatMoney } from '@/lib/money';

// Amounts are written in the device's own grouping, so expectations are built the same way.
const inr = (minor: number) => formatMoney(minor, 'INR');

const today = new Date();
const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => iso(new Date(today.getTime() - n * 86_400_000));

const bank = { id: 'bank', name: 'HDFC', type: 'bank', currency: 'INR', archived: false } as Account;
const fund = {
  id: 'fund',
  name: 'Nifty 50',
  type: 'savings',
  currency: 'INR',
  archived: false,
  openingBalanceMinor: 400_000_00,
  currentBalanceMinor: 438_000_00,
  createdAt: `${daysAgo(500)} 10:00:00`,
  investment: {
    investedMinor: 400_000_00,
    takenOutMinor: 0,
    gainMinor: 38_000_00,
    valuedAt: daysAgo(12),
    lastValueMinor: 438_000_00,
    kind: 'mutual_fund',
    fundingAccountId: 'bank',
    investedSince: daysAgo(500),
  },
} as Account;
const gold = {
  ...fund,
  id: 'gold',
  name: 'Digital gold',
  currentBalanceMinor: 100_000_00,
  openingBalanceMinor: 100_000_00,
  createdAt: `${daysAgo(500)} 10:00:00`,
  investment: {
    ...fund.investment,
    investedMinor: 100_000_00,
    gainMinor: null,
    valuedAt: null,
    lastValueMinor: null,
    kind: 'gold',
    fundingAccountId: null,
  },
} as Account;
const sip = {
  id: 'r1',
  type: 'transfer',
  accountId: 'bank',
  toAccountId: 'fund',
  categoryId: null,
  amountMinor: 10_000_00,
  note: 'SIP',
  paymentMode: null,
  frequency: 'monthly',
  intervalCount: 1,
  nextRunDate: '2030-11-05',
  endDate: null,
  active: true,
} as RecurringRule;

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<InvestmentsScreen />);
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const press = async (tree: ReactTestRenderer, title: string) =>
  act(async () => {
    tree.root
      .find(
        (n) =>
          (n.props.title === title || n.props.label === title || n.props.accessibilityLabel === title) &&
          typeof n.props.onPress === 'function'
      )
      .props.onPress();
  });

const openHolding = async (tree: ReactTestRenderer, name: string) => {
  const row = tree.root.find(
    (n) => n.props.accessibilityLabel?.startsWith(`${name}, `) && typeof n.props.onPress === 'function'
  );
  await act(async () => row.props.onPress());
};

beforeEach(() => {
  mockFocusCallbacks.clear();
  mockHide = false;
  mockPush.mockClear();
  mockRule.mockClear();
  mockValue.mockClear();
  mockValuations.mockResolvedValue([
    {
      id: 'v2',
      date: daysAgo(12),
      valueMinor: 438_000_00,
      investedMinor: 400_000_00,
      takenOutMinor: 0,
      gainMinor: 38_000_00,
    },
    {
      id: 'v1',
      date: daysAgo(90),
      valueMinor: 420_000_00,
      investedMinor: 400_000_00,
      takenOutMinor: 0,
      gainMinor: 20_000_00,
    },
  ]);
  mockAccounts.mockResolvedValue([bank, fund, gold]);
  mockRules.mockResolvedValue([sip]);
  mockHistory.mockResolvedValue({
    flows: [],
    valuations: [{ accountId: 'fund', date: daysAgo(12), valueMinor: 438_000_00 }],
  });
});

describe('Investments page', () => {
  it('shows the shared loading placeholders while the data loads, not an empty screen', async () => {
    const { Skeleton } = require('@/components/Skeleton');
    let release!: (accounts: Account[]) => void;
    mockAccounts.mockReturnValueOnce(new Promise<Account[]>((resolve) => (release = resolve)));
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<InvestmentsScreen />);
    });
    expect(tree.root.findAllByType(Skeleton).length).toBeGreaterThan(0);
    expect(texts(tree)).not.toContain('Invest money');
    expect(texts(tree)).not.toContain('Start tracking');
    await act(async () => {
      release([bank, fund, gold]);
    });
    expect(tree.root.findAllByType(Skeleton)).toHaveLength(0);
    expect(texts(tree)).toContain('Invest money');
    act(() => tree.unmount());
  });

  it('keeps holdings visible after a failed refresh and offers a working retry', async () => {
    const tree = await render();
    mockAccounts.mockRejectedValueOnce(new Error('Refresh failed'));
    await act(async () => {
      for (const focus of [...mockFocusCallbacks]) focus()?.();
    });
    expect(texts(tree)).toContain('Refresh failed');
    expect(texts(tree)).toContain('Nifty 50');
    await press(tree, 'Retry');
    expect(texts(tree)).not.toContain('Refresh failed');
    act(() => tree.unmount());
  });
  it('shows what the holdings add up to, with the gain from the ones that have a value', async () => {
    const shown = texts(await render());
    expect(shown).toContain('Worth now');
    const tree = await render();
    // 4,38,000 + 1,00,000, read out by the animated figure
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === inr(538_000_00)).length).toBeGreaterThan(
      0
    );
    expect(texts(tree).join(' ')).toContain(inr(500_000_00)); // put in
    expect(shown).toContain('Nifty 50');
    expect(shown).toContain('Digital gold');
    // The next step names the one with no value.
    expect(shown).toContain('Digital gold has no value yet');
  });

  it('lists what is coming up, with the month’s SIP total', async () => {
    const tree = await render();
    expect(texts(tree)).toContain(`  ${inr(10_000_00)} a month in SIPs`);
    const tile = tree.root.find(
      (n) =>
        /^SIP into Nifty 50/.test(n.props.accessibilityLabel ?? '') && typeof n.props.onPress === 'function'
    );
    expect(tile.props.accessibilityLabel).toContain(inr(10_000_00));
    expect(tile.props.accessibilityLabel).toContain('from HDFC');
  });

  it('masks every figure while savings are hidden', async () => {
    mockHide = true;
    const shown = texts(await render()).join(' ');
    expect(shown).not.toContain(inr(538_000_00));
    expect(shown).not.toContain(inr(438_000_00));
    expect(shown).toContain('••••');
  });

  it('opens Add as a transfer into the holding from its funding account, once a holding is picked', async () => {
    const tree = await render();
    await press(tree, 'Invest money');
    // Two holdings: it asks which one first.
    expect(mockPush).not.toHaveBeenCalled();
    const picker = tree.root.find((n) => n.props.title === 'Invest in which one?');
    await act(async () => picker.props.onPick(picker.props.holdings[0]));
    expect(mockPush).toHaveBeenCalledWith('/add-transaction?type=transfer&accountId=bank&toAccountId=fund');
  });

  it('goes straight to Add when there is a single holding', async () => {
    mockAccounts.mockResolvedValue([bank, fund]);
    const tree = await render();
    await press(tree, 'Invest money');
    expect(mockPush).toHaveBeenCalledWith('/add-transaction?type=transfer&accountId=bank&toAccountId=fund');
  });

  it('opens the recurring sheet prefilled as a monthly transfer into the holding for a new SIP', async () => {
    mockAccounts.mockResolvedValue([bank, fund]);
    const tree = await render();
    await press(tree, 'Add a SIP');
    const [editing, prefill] = mockRule.mock.calls[mockRule.mock.calls.length - 1];
    expect(editing).toBeNull();
    expect(prefill).toMatchObject({
      type: 'transfer',
      accountId: 'bank',
      toAccountId: 'fund',
      note: 'SIP',
      categoryId: null,
    });
  });

  it('edits an existing SIP in the same sheet', async () => {
    const tree = await render();
    const row = tree.root.find(
      (n) =>
        /^SIP into Nifty 50/.test(n.props.accessibilityLabel ?? '') && typeof n.props.onPress === 'function'
    );
    await act(async () => row.props.onPress());
    expect(mockRule.mock.calls[mockRule.mock.calls.length - 1][0]).toMatchObject({ id: 'r1' });
  });

  it('opens Update values and the add-investment form', async () => {
    const tree = await render();
    await press(tree, 'Update values');
    expect(texts(tree)).toContain('updating');
    await press(tree, 'Add an investment');
    expect(texts(tree)).toContain('add-investment');
  });

  it('opens a holding in place of the list, and Back brings the list again', async () => {
    const tree = await render();
    await openHolding(tree, 'Nifty 50');
    let shown = texts(tree);
    expect(shown).toContain('Values you entered');
    expect(shown).not.toContain('Holdings');
    expect(shown).not.toContain('Digital gold');
    // What it moved by itself since the value before.
    expect(shown).toContain(`+${inr(18_000_00)}`);
    expect(shown).toEqual(expect.arrayContaining(['+9.5%', 'so far']));
    await press(tree, 'Back');
    shown = texts(tree);
    expect(shown).toContain('Holdings');
    expect(shown).not.toContain('Values you entered');
  });

  it('acts on the open holding: update, correct a value, invest, withdraw, its SIP and its account', async () => {
    const tree = await render();
    await openHolding(tree, 'Nifty 50');
    await press(tree, 'Update value');
    expect(mockValue).toHaveBeenLastCalledWith('fund', null);
    const value = tree.root.find(
      (n) =>
        /^Edit the value from/.test(n.props.accessibilityLabel ?? '') &&
        n.props.accessibilityLabel.includes(inr(420_000_00)) &&
        typeof n.props.onPress === 'function'
    );
    await act(async () => value.props.onPress());
    expect(mockValue).toHaveBeenLastCalledWith('fund', 'v1');
    await press(tree, 'Invest');
    expect(mockPush).toHaveBeenLastCalledWith(
      '/add-transaction?type=transfer&accountId=bank&toAccountId=fund'
    );
    await press(tree, 'Withdraw');
    expect(mockPush).toHaveBeenLastCalledWith(
      '/add-transaction?type=transfer&accountId=fund&toAccountId=bank'
    );
    const sipRow = tree.root.find(
      (n) => /^Next SIP/.test(n.props.accessibilityLabel ?? '') && typeof n.props.onPress === 'function'
    );
    await act(async () => sipRow.props.onPress());
    expect(mockRule.mock.calls[mockRule.mock.calls.length - 1][0]).toMatchObject({ id: 'r1' });
    await press(tree, 'Nifty 50: entries and account details');
    expect(texts(tree)).toContain('summary-open');
  });

  it('says so when the values cannot be read, and reads them again on Retry', async () => {
    mockValuations.mockRejectedValueOnce(new Error('No'));
    const tree = await render();
    await openHolding(tree, 'Nifty 50');
    expect(texts(tree)).toContain('Couldn’t load the values you entered.');
    await press(tree, 'Retry');
    expect(texts(tree)).toContain('Values you entered');
    expect(texts(tree)).not.toContain('Couldn’t load the values you entered.');
  });

  it('asks when the money from before Yume went in, instead of showing a wrong yearly rate', async () => {
    const undated = { ...fund, investment: { ...fund.investment, investedSince: null } } as Account;
    mockAccounts.mockResolvedValue([bank, undated]);
    const tree = await render();
    expect(texts(tree).some((t) => t === 'a year')).toBe(false);
    expect(texts(tree)).toEqual(expect.arrayContaining(['+9.5%', 'so far']));
    await press(tree, 'When did Nifty 50 start?. Add date');
    expect(texts(tree)).toContain('edit-fund');
    mockAccounts.mockResolvedValue([bank, fund]);
    expect(texts(await render()).some((t) => t === 'a year')).toBe(true);
  });

  it('counts a deposit at its estimate, marked as one, and lists when it matures', async () => {
    const deposit = {
      ...fund,
      id: 'fd',
      name: 'SBI FD',
      interestRateAnnualBp: 700,
      investment: {
        ...fund.investment,
        kind: 'fixed_deposit',
        valuedAt: daysAgo(200),
        maturityDate: '2099-03-01',
      },
    } as Account;
    mockAccounts.mockResolvedValue([bank, deposit]);
    mockRules.mockResolvedValue([]);
    const tree = await render();
    expect(texts(tree).some((t) => /^≈/.test(t))).toBe(true);
    // An old value is no reason to ask for one: the estimate stands in for it.
    expect(
      tree.root.findAll((n) => /\. (Update|Add date)$/.test(n.props.accessibilityLabel ?? ''))
    ).toHaveLength(0);
    expect(
      tree.root.findAll((n) => /^SBI FD matures 1 Mar 2099/.test(n.props.accessibilityLabel ?? '')).length
    ).toBeGreaterThan(0);
    await openHolding(tree, 'SBI FD');
    expect(texts(tree)).toContain('Estimated at 7% a year');
  });

  it('puts the best return first when asked', async () => {
    const silver = {
      ...fund,
      id: 'silver',
      name: 'Silver',
      currentBalanceMinor: 20_000_00,
      investment: { ...fund.investment, investedMinor: 10_000_00, gainMinor: 10_000_00 },
    } as Account;
    mockAccounts.mockResolvedValue([bank, fund, silver]);
    const tree = await render();
    const order = () => {
      const shown = texts(tree);
      const list = shown.slice(shown.indexOf('Holdings'));
      return ['Nifty 50', 'Silver'].sort((a, b) => list.indexOf(a) - list.indexOf(b));
    };
    expect(order()).toEqual(['Nifty 50', 'Silver']);
    await press(tree, 'Biggest first. Show the best return first');
    expect(order()).toEqual(['Silver', 'Nifty 50']);
  });

  it('draws no chart until there are two days to join', async () => {
    mockAccounts.mockResolvedValue([bank, fund]);
    mockHistory.mockResolvedValue({ flows: [], valuations: [] });
    expect(texts(await render())).not.toContain('Over time');
  });

  it('invites a first investment when there are none', async () => {
    mockAccounts.mockResolvedValue([bank]);
    mockRules.mockResolvedValue([]);
    mockHistory.mockResolvedValue({ flows: [], valuations: [] });
    const tree = await render();
    expect(texts(tree)).toContain('Start tracking in 3 steps');
    await press(tree, 'Add your first investment');
    expect(texts(tree)).toContain('add-investment');
  });
});

it('keeps foreign holdings visible without offering an empty investment or SIP picker', async () => {
  mockAccounts.mockResolvedValue([bank, { ...fund, currency: 'USD' }]);
  mockRules.mockResolvedValue([]);
  const tree = await render();
  const shown = texts(tree);
  expect(shown).toContain('Nifty 50');
  expect(shown).not.toContain('Holdings');
  expect(shown).not.toContain('Invest money');
  expect(shown).not.toContain('Add a SIP');
  expect(shown).not.toContain('Coming up');
  // It opens its own sheet: the ring and its page are for the default currency.
  await openHolding(tree, 'Nifty 50');
  expect(texts(tree)).toContain('summary-open');
  await press(tree, 'Add an investment in INR');
  expect(texts(tree)).toContain('add-investment');
  act(() => tree.unmount());
});
