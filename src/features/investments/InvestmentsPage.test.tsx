/**
 * The Investments page: totals and holdings from the accounts, the gain and yearly rate, SIPs, the actions
 * (Invest opens Add into the holding; Add a SIP opens the recurring sheet prefilled) and hidden amounts.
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
// Presses follow each other faster than a real double tap would be told apart.
jest.mock('@/lib/pushOnce', () => ({
  pushOnce: (href: unknown) => require('expo-router').router.push(href),
}));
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
jest.mock('@/features/profile/AccountDetailModal', () => ({ AccountDetailModal: () => null }));
jest.mock('@/features/profile/AddAccountModal', () => ({
  AddAccountModal: (p: { visible: boolean; initialChoice?: string }) =>
    require('react').createElement(
      require('react-native').Text,
      { testID: 'add-account' },
      p.visible ? `add-${p.initialChoice}` : ''
    ),
}));
const mockRule = jest.fn();
const mockRuleAccounts = jest.fn();
jest.mock('@/features/recurring/RuleModal', () => ({
  RuleModal: (p: { visible: boolean; editing: unknown; prefill: unknown; accounts: unknown }) => {
    mockRuleAccounts(p.accounts);
    if (p.visible) mockRule(p.editing, p.prefill);
    return null;
  },
}));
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

beforeEach(() => {
  mockFocusCallbacks.clear();
  mockHide = false;
  mockPush.mockClear();
  mockRule.mockClear();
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
    expect(texts(tree)).not.toContain('No investments yet');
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
    expect(shown.some((t) => /1 holding has no value yet/.test(t))).toBe(true);
  });

  it('lists the SIPs with where each comes from and the month’s total', async () => {
    mockRules.mockResolvedValue([sip, { ...sip, id: 'r2', toAccountId: 'gold', amountMinor: 2_500_00 }]);
    const shown = texts(await render());
    // The pieces of the caption are glued with non-breaking spaces so a date never splits; read them as spaces.
    expect(shown.some((t) => / · from HDFC · next /.test(t.replace(/\u00A0/g, ' ')))).toBe(true);
    // Each piece is whole: a wrap can fall between them, never inside the date.
    const caption = shown.find((t) => /from\u00A0HDFC/.test(t))!;
    expect(caption.split(' · ').every((piece) => !/ /.test(piece))).toBe(true);
    // The heading adds up every running SIP; each row shows its own.
    expect(shown).toContain(`SIPs · ${inr(12_500_00)} a month`);
    expect(shown).toContain(inr(10_000_00));
  });

  it('masks every figure while savings are hidden', async () => {
    mockHide = true;
    const shown = texts(await render()).join(' ');
    expect(shown).toContain('••••');
    expect(shown).not.toMatch(/₹\d/);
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
      (n) => n.props.label === 'Nifty 50' && n.props.value && typeof n.props.onPress === 'function'
    );
    await act(async () => row.props.onPress());
    expect(mockRule.mock.calls[mockRule.mock.calls.length - 1][0]).toMatchObject({ id: 'r1' });
  });

  it('keeps the archived account a paused SIP is paid from', async () => {
    mockAccounts.mockResolvedValue([
      { ...bank, id: 'other', name: 'Other bank' },
      { ...bank, archived: true },
      { ...bank, id: 'unused', name: 'Closed bank', archived: true },
      fund,
    ]);
    mockRules.mockResolvedValue([{ ...sip, active: false }]);
    await render();
    const passed = mockRuleAccounts.mock.calls.at(-1)![0] as Account[];
    expect(passed.map((a) => a.id)).toEqual(['other', 'bank', 'fund']);
  });

  it('keeps the prefilled SIP form as it is when the page reloads behind it', async () => {
    mockAccounts.mockResolvedValue([bank, fund]);
    const tree = await render();
    await press(tree, 'Add a SIP');
    const first = mockRule.mock.calls.at(-1)![1];
    mockAccounts.mockResolvedValue([bank, { ...fund, currentBalanceMinor: 1 }]);
    await act(async () => {
      for (const focus of [...mockFocusCallbacks]) focus()?.();
    });
    expect(mockRuleAccounts.mock.calls.at(-1)![0]).toContainEqual(
      expect.objectContaining({ id: 'fund', currentBalanceMinor: 1 })
    );
    expect(mockRule.mock.calls.at(-1)![1]).toBe(first);
  });

  it('opens a holding’s sheet, Update values and the add-investment form', async () => {
    const tree = await render();
    const row = tree.root.find(
      (n) => n.props.title === 'Digital gold' && typeof n.props.onPress === 'function'
    );
    await act(async () => row.props.onPress());
    expect(texts(tree)).toContain('summary-open');
    await press(tree, 'Update values');
    expect(texts(tree)).toContain('updating');
    await press(tree, 'Add an investment');
    expect(texts(tree)).toContain('add-investment');
  });

  it('shows a deposit’s estimate and maturity under its name', async () => {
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
    const shown = texts(await render());
    expect(shown.some((t) => t.includes('≈ ') && t.includes('at 7%'))).toBe(true);
    expect(shown.some((t) => t.includes('Matures 1 Mar 2099'))).toBe(true);
  });

  it('leaves the trend out until there are two points to draw', async () => {
    const { PortfolioChart } = require('@/features/investments/PortfolioChart');
    expect((await render()).root.findAllByType(PortfolioChart)).toHaveLength(1);
    mockAccounts.mockResolvedValue([bank, { ...fund, createdAt: `${daysAgo(0)} 10:00:00` }]);
    mockHistory.mockResolvedValue({ flows: [], valuations: [] });
    expect((await render()).root.findAllByType(PortfolioChart)).toHaveLength(0);
  });

  it('invites a first investment when there are none', async () => {
    mockAccounts.mockResolvedValue([bank]);
    mockRules.mockResolvedValue([]);
    mockHistory.mockResolvedValue({ flows: [], valuations: [] });
    const tree = await render();
    expect(texts(tree)).toContain('No investments yet');
    // The button on the empty page, not the header's.
    const button = tree.root.find(
      (n) => n.props.title === 'Add an investment' && typeof n.props.onPress === 'function'
    );
    await act(async () => button.props.onPress());
    expect(texts(tree)).toContain('add-investment');
  });
});

it('keeps foreign holdings visible without offering an empty investment or SIP picker', async () => {
  mockAccounts.mockResolvedValue([bank, { ...fund, currency: 'USD' }]);
  mockRules.mockResolvedValue([]);
  const tree = await render();
  const shown = texts(tree);
  expect(shown).toContain('Nifty 50');
  expect(shown).not.toContain('Holdings · 0');
  expect(shown).not.toContain('Invest money');
  expect(shown).not.toContain('Add a SIP');
  await press(tree, 'Add an investment in INR');
  expect(texts(tree)).toContain('add-investment');
  act(() => tree.unmount());
});
