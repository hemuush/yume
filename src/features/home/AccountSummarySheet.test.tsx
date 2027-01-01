/** The read-only account peek on Home: tabs, in/out figures, a card's bill, latest entries, and load failures. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

jest.setTimeout(120000);

const mockFlow = jest.fn(async (..._a: unknown[]) => undefined as unknown);
const mockList = jest.fn(async (..._a: unknown[]) => [] as unknown);
const mockCycle = jest.fn(async (..._a: unknown[]) => null as unknown);
const mockValuations = jest.fn(async (..._a: unknown[]) => [] as unknown);
const mockRules = jest.fn(async (..._a: unknown[]) => [] as unknown);
jest.mock('@/db/ledger', () => ({
  getAccountFlow: (...a: unknown[]) => mockFlow(...a),
  listTransactions: (...a: unknown[]) => mockList(...a),
}));
jest.mock('@/db/cardCycles', () => ({ getCardCycle: (...a: unknown[]) => mockCycle(...a) }));
jest.mock('@/db/valuations', () => ({ listValuations: (...a: unknown[]) => mockValuations(...a) }));
jest.mock('@/db/recurring', () => ({ listRecurringRules: (...a: unknown[]) => mockRules(...a) }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8CCED6' }) }));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
}));
function mockStub(testID: string) {
  return (p: object) => require('react').createElement(require('react-native').View, { testID, ...p });
}
jest.mock('./AccountFigure', () => ({ AccountFigure: mockStub('card') }));
jest.mock('@/components/SheetTabs', () => ({ SheetTabs: mockStub('tabs') }));
jest.mock('./RecentTransactionRow', () => ({ RecentTransactionRow: mockStub('row') }));
jest.mock('@/features/transactions/TransactionDetailModal', () => ({
  TransactionDetailModal: mockStub('entry'),
}));
jest.mock('@/features/investments/InvestmentPanel', () => ({ InvestmentPanel: mockStub('panel') }));
jest.mock('@/features/investments/UpdateValueSheet', () => ({ UpdateValueSheet: mockStub('value-sheet') }));

import { theme } from '@/constants/theme';
import { AccountSummarySheet } from './AccountSummarySheet';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { formatMoney } from '@/lib/money';
import { CURRENT_PERIOD } from '@/lib/period';
import type { Account, Category, Transaction } from '@/types';

const account = (over: Partial<Account> = {}) =>
  ({
    id: 'a1',
    name: 'Test Bank',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 0,
    currentBalanceMinor: 500_000,
    creditLimitMinor: null,
    statementDay: null,
    dueDay: null,
    interestRateAnnualBp: null,
    archived: false,
    createdAt: '2026-01-01',
    ...over,
  }) as Account;

const flow = {
  inMinor: 400_000,
  outMinor: 100_000,
  incomeMinor: 300_000,
  transferInMinor: 100_000,
  expenseMinor: 100_000,
  transferOutMinor: 0,
};
const tx = (id: string) =>
  ({ id, type: 'expense', accountId: 'a1', toAccountId: null, categoryId: 'c1' }) as unknown as Transaction;
const cycle = (over: object = {}) => ({
  accountId: 'a1',
  accountName: 'Test Card',
  cycleStart: '2026-06-02',
  cycleEnd: '2026-07-01',
  spentThisCycleMinor: 250_000,
  statementDate: '2026-06-01',
  statementMinor: 900_000,
  paidSinceMinor: 300_000,
  dueDate: '2026-06-20',
  leftToPayMinor: 600_000,
  daysUntilDue: 5,
  minimumMinor: null,
  leftMinimumMinor: null,
  ...over,
});

const mounted: ReactTestRenderer[] = [];
const byId = (t: ReactTestRenderer, id: string) => t.root.findByProps({ testID: id });
const has = (t: ReactTestRenderer, id: string) => t.root.findAllByProps({ testID: id }).length > 0;
const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
const button = (t: ReactTestRenderer, title: string) =>
  t.root.findAllByType(PrimaryButton).find((b) => b.props.title === title);

function element(props: Partial<React.ComponentProps<typeof AccountSummarySheet>> = {}) {
  return (
    <AccountSummarySheet
      account={account()}
      cursor={CURRENT_PERIOD}
      accounts={[account()]}
      categories={[{ id: 'c1', name: 'Test Food' } as Category]}
      onClose={jest.fn()}
      onAdd={jest.fn()}
      onEdit={jest.fn()}
      onSeeAll={jest.fn()}
      {...props}
    />
  );
}
async function render(props: Partial<React.ComponentProps<typeof AccountSummarySheet>> = {}) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(element(props));
  });
  mounted.push(tree);
  return tree;
}
const pickTab = (t: ReactTestRenderer, value: string) =>
  act(async () => byId(t, 'tabs').props.onChange(value));

beforeEach(() => {
  mockHide = false;
  mockFlow.mockResolvedValue(flow);
  mockList.mockResolvedValue([]);
  mockCycle.mockResolvedValue(null);
  mockValuations.mockResolvedValue([]);
  mockRules.mockResolvedValue([]);
});
afterEach(() => {
  act(() => mounted.splice(0).forEach((t) => t.unmount()));
  jest.clearAllMocks();
});

describe('AccountSummarySheet', () => {
  it('does not show the previous account’s amounts while another account loads', async () => {
    const first = account({ id: 'first', type: 'savings' });
    const second = account({ id: 'second' });
    mockHide = true;
    const tree = await render({ account: first, accounts: [first, second] });
    let resolve!: (data: typeof flow) => void;
    mockFlow.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    await act(async () => tree.update(element({ account: second, accounts: [first, second] })));
    expect(texts(tree)).not.toContain(`+${formatMoney(flow.inMinor)}`);
    await act(async () => resolve({ ...flow, inMinor: 520_000 }));
    expect(texts(tree)).toContain(`+${formatMoney(520_000)}`);
  });

  it('renders nothing without an account', async () => {
    const tree = await render({ account: null });
    expect(tree.toJSON()).toBeNull();
    expect(mockFlow).not.toHaveBeenCalled();
  });

  it('opens on the money in and out, with the net and what each side was made of', async () => {
    const tree = await render();
    expect(byId(tree, 'card').props.figure).toBe(formatMoney(500_000));
    expect(byId(tree, 'card').props.per).toBe('balance');
    expect(byId(tree, 'card').props.meta).toBeUndefined();
    const t = texts(tree);
    expect(t).toContain(`+${formatMoney(400_000)}`);
    expect(t).toContain(`−${formatMoney(100_000)}`);
    expect(t).toContain(`Income ${formatMoney(300_000)} · from your accounts ${formatMoney(100_000)}`);
    // A plain "Spent" would only repeat the amount beside the bar.
    expect(t.some((x) => x.startsWith('Spent'))).toBe(false);
    // The signed net says which way the money went; no line repeats it in words.
    expect(t.some((x) => x.includes('than went out'))).toBe(false);
    expect(t).toContain('Net');
  });

  it.each([
    [1, 30],
    [2, 60],
  ])('keeps In, Out and Net on one line at text scale %s: a label column of %i dp', async (scale, width) => {
    const spy = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 360, height: 800, fontScale: scale, scale: 1 });
    const tree = await render();
    const labels = tree.root
      .findAllByType(require('react-native').Text)
      .filter((t) => ['In', 'Out', 'Net'].includes(String(t.props.children)));
    expect(labels).toHaveLength(3);
    for (const label of labels) {
      expect(require('react-native').StyleSheet.flatten(label.props.style).width).toBe(width);
    }
    spy.mockRestore();
  });

  it('names a transfer-only side without repeating its amount', async () => {
    mockFlow.mockResolvedValue({ ...flow, inMinor: 100_000, incomeMinor: 0, transferInMinor: 100_000 });
    const tree = await render();
    expect(texts(tree)).toContain('from your accounts');
    expect(texts(tree).some((x) => x.includes('from your accounts ₹'))).toBe(false);
  });

  it('asks for the flow of this account over the period it is looking at', async () => {
    await render();
    expect(mockFlow).toHaveBeenCalledWith('a1', { start: expect.any(String), end: expect.any(String) });
    expect(mockList).toHaveBeenCalledWith({ accountId: 'a1', limit: 3 });
  });

  it('says so when nothing moved', async () => {
    mockFlow.mockResolvedValue({
      ...flow,
      inMinor: 0,
      outMinor: 0,
      incomeMinor: 0,
      transferInMinor: 0,
      expenseMinor: 0,
    });
    const tree = await render();
    expect(texts(tree)).toContain('Nothing moved in or out this month.');
  });

  it('says so when in and out cancel exactly', async () => {
    mockFlow.mockResolvedValue({ ...flow, inMinor: 100_000, outMinor: 100_000 });
    const tree = await render();
    expect(texts(tree)).toContain('Everything that came in went out.');
  });

  it('says it was a year when browsing a year', async () => {
    mockFlow.mockResolvedValue({ ...flow, inMinor: 0, outMinor: 0 });
    const tree = await render({ cursor: { granularity: 'year', offset: 0 } });
    expect(texts(tree)).toContain('Nothing moved in or out this year.');
  });

  it('names a past month instead of saying "this month", and a past year likewise', async () => {
    mockFlow.mockResolvedValue({ ...flow, inMinor: 0, outMinor: 0 });
    const { periodLabel } = require('@/lib/period');
    const month = await render({ cursor: { granularity: 'month', offset: -1 } });
    expect(texts(month)).toContain(
      `Nothing moved in or out during ${periodLabel({ granularity: 'month', offset: -1 })}.`
    );
    expect(texts(month)).not.toContain('Nothing moved in or out this month.');
    const year = await render({ cursor: { granularity: 'year', offset: -1 } });
    expect(texts(year)).toContain(
      `Nothing moved in or out during ${periodLabel({ granularity: 'year', offset: -1 })}.`
    );
  });

  it('shows a failure instead of an empty month when the figures cannot be read', async () => {
    mockFlow.mockRejectedValue(new Error('disk'));
    const tree = await render();
    expect(texts(tree)).toContain('Couldn’t load this account’s figures');
    await pickTab(tree, 'latest');
    expect(texts(tree)).toContain('Couldn’t load this account’s entries');
  });

  it('reads the figures again on Retry', async () => {
    mockFlow.mockRejectedValueOnce(new Error('disk'));
    const tree = await render();
    const retry = tree.root.findAllByType(PrimaryButton).find((b) => b.props.title === 'Retry')!;
    await act(async () => retry.props.onPress());
    expect(texts(tree)).not.toContain('Couldn’t load this account’s figures');
    expect(texts(tree)).toContain(`+${formatMoney(400_000)}`);
  });

  it('lists the latest entries and opens Activity for the account', async () => {
    mockList.mockResolvedValue([tx('t1'), tx('t2')]);
    const onSeeAll = jest.fn();
    const tree = await render({ onSeeAll });
    await pickTab(tree, 'latest');
    expect(new Set(tree.root.findAllByProps({ testID: 'row' }).map((n) => n.props.tx.id))).toEqual(
      new Set(['t1', 't2'])
    );
    const see = tree.root.findAll(
      (n) => n.props.accessibilityLabel === 'See everything in Test Bank in Activity' && !!n.props.onPress
    )[0];
    act(() => see.props.onPress());
    expect(onSeeAll).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }));
  });

  it('says so when nothing is recorded, and offers no See all', async () => {
    const tree = await render();
    await pickTab(tree, 'latest');
    expect(texts(tree)).toContain('No entries yet.');
    expect(texts(tree)).not.toContain('See all in Activity');
  });

  it('uses the account currency for latest entries as well as the summary', async () => {
    mockList.mockResolvedValue([{ ...tx('usd-expense'), amountMinor: 10_000 }]);
    const usd = account({ currency: 'USD' });
    const tree = await render({ account: usd, accounts: [usd] });
    await pickTab(tree, 'latest');
    expect(byId(tree, 'row').props.currency).toBe('USD');
  });

  it('hands the account to Edit and to Add expense here', async () => {
    const onEdit = jest.fn();
    const onAdd = jest.fn();
    const tree = await render({ onEdit, onAdd });
    act(() => button(tree, 'Edit account')!.props.onPress());
    act(() => button(tree, 'Add expense here')!.props.onPress());
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }));
  });

  it('turns the add button into a transfer for a savings account', async () => {
    const savings = account({ type: 'savings' });
    const tree = await render({ account: savings, accounts: [savings] });
    expect(button(tree, 'Transfer from here')).toBeDefined();
    expect(button(tree, 'Add expense here')).toBeUndefined();
  });

  it('masks a savings balance and its flow when amounts are hidden, but not a bank balance', async () => {
    mockHide = true;
    const savings = account({ type: 'savings' });
    const hidden = await render({ account: savings, accounts: [savings] });
    expect(byId(hidden, 'card').props.figure).not.toBe(formatMoney(500_000));
    expect(texts(hidden).some((s) => s.includes('••••'))).toBe(true);

    const bank = await render();
    expect(byId(bank, 'card').props.figure).toBe(formatMoney(500_000));
  });

  it('follows the accounts list so a new balance shows without reopening', async () => {
    const tree = await render();
    await act(async () => {
      tree.update(element({ accounts: [account({ currentBalanceMinor: 900_000 })] }));
    });
    expect(byId(tree, 'card').props.figure).toBe(formatMoney(900_000));
  });
});

describe('AccountSummarySheet — credit card bill', () => {
  const card = account({ type: 'credit_card', name: 'Test Card', statementDay: 1, dueDay: 20 });

  it('shows the cycle, the last statement, what was paid and what is left', async () => {
    mockCycle.mockResolvedValue(cycle());
    const tree = await render({ account: card, accounts: [card] });
    const t = texts(tree);
    expect(t).toContain('Bill');
    expect(t).toContain(formatMoney(250_000));
    expect(t).toContain(formatMoney(900_000));
    expect(t).toContain(formatMoney(300_000));
    expect(t.some((s) => s.startsWith('Left to pay by '))).toBe(true);
  });

  it('offers Pay bill for what is left, and hands that amount on', async () => {
    mockCycle.mockResolvedValue(cycle());
    const onPayBill = jest.fn();
    const tree = await render({ account: card, accounts: [card], onPayBill });
    const pay = button(tree, `Pay bill · ${formatMoney(600_000)}`)!;
    act(() => pay.props.onPress());
    expect(onPayBill).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }), 600_000);
  });

  it('shows the minimum due and offers to pay just that, with what it costs to', async () => {
    mockCycle.mockResolvedValue(cycle({ minimumMinor: 45_000, leftMinimumMinor: 20_000 }));
    const onPayBill = jest.fn();
    const tree = await render({ account: card, accounts: [card], onPayBill });
    const t = texts(tree);
    expect(t).toContain('Minimum due');
    expect(t).toContain(formatMoney(45_000));
    expect(t.some((s) => s.includes('interest starts on the rest'))).toBe(true);
    act(() => button(tree, `Pay minimum · ${formatMoney(20_000)}`)!.props.onPress());
    expect(onPayBill).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }), 20_000);
  });

  it('offers no Pay minimum when none is set, it is met, or it is the whole bill', async () => {
    for (const over of [
      {},
      { minimumMinor: 45_000, leftMinimumMinor: 0 },
      { minimumMinor: 600_000, leftMinimumMinor: 600_000 },
    ]) {
      mockCycle.mockResolvedValue(cycle(over));
      const tree = await render({ account: card, accounts: [card], onPayBill: jest.fn() });
      expect(
        tree.root.findAllByType(PrimaryButton).some((b) => String(b.props.title).startsWith('Pay minimum'))
      ).toBe(false);
    }
  });

  it('adds a card charge in Fees & Charges when that category exists', async () => {
    mockCycle.mockResolvedValue(cycle());
    const onAddCharge = jest.fn();
    const tree = await render({
      account: card,
      accounts: [card],
      onAddCharge,
      categories: [{ id: 'fees', name: 'Fees & Charges', kind: 'expense', archived: false } as Category],
    });
    act(() => button(tree, 'Add a card charge')!.props.onPress());
    expect(onAddCharge).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }), 'fees');
  });

  it('keeps “Money in and out” clear of the card charge button when the card has no bill', async () => {
    const gap = (t: ReactTestRenderer) =>
      StyleSheet.flatten(
        t.root.findAllByType(Text).find((n) => n.props.children === 'Money in and out')!.props.style
      ).marginTop;
    expect(gap(await render({ account: card, accounts: [card], onAddCharge: jest.fn() }))).toBeGreaterThan(
      12
    );
    expect(gap(await render({ onAddCharge: jest.fn() }))).toBeUndefined();
  });

  it('offers no card charge on an ordinary account', async () => {
    const tree = await render({ onAddCharge: jest.fn() });
    expect(button(tree, 'Add a card charge')).toBeUndefined();
  });

  it('says how much of the limit is used and what is left, and warns above 30%', async () => {
    mockCycle.mockResolvedValue(cycle());
    const limited = { ...card, creditLimitMinor: 1_200_000, currentBalanceMinor: -420_000 };
    const t = texts(await render({ account: limited, accounts: [limited] }));
    expect(t).toContain('35%');
    expect(t.some((s) => s.includes('available') && s.includes(formatMoney(780_000)))).toBe(true);
    expect(t.some((s) => s.includes('usual guide for a healthy credit score'))).toBe(true);
  });

  it('shows no warning at a low use, and says so when over the limit', async () => {
    mockCycle.mockResolvedValue(cycle());
    const low = { ...card, creditLimitMinor: 1_200_000, currentBalanceMinor: -100_000 };
    expect(texts(await render({ account: low, accounts: [low] })).join(' ')).not.toContain('credit score');
    const over = { ...card, creditLimitMinor: 100_000, currentBalanceMinor: -120_000 };
    expect(
      texts(await render({ account: over, accounts: [over] })).some((s) => s.includes('over the limit'))
    ).toBe(true);
  });

  it('says Paid in full and offers no Pay bill once nothing is left', async () => {
    mockCycle.mockResolvedValue(cycle({ leftToPayMinor: 0 }));
    const tree = await render({ account: card, accounts: [card], onPayBill: jest.fn() });
    expect(texts(tree)).toContain('Paid in full');
    expect(
      tree.root.findAllByType(PrimaryButton).some((b) => String(b.props.title).startsWith('Pay bill'))
    ).toBe(false);
  });

  it('says there is nothing to pay when the statement had nothing on it', async () => {
    mockCycle.mockResolvedValue(cycle({ statementMinor: 0, paidSinceMinor: 0, leftToPayMinor: 0 }));
    const tree = await render({ account: card, accounts: [card] });
    expect(texts(tree)).toContain('Nothing to pay');
    expect(texts(tree)).not.toContain('Paid in full');
  });

  it('says a bill is late once it is past due', async () => {
    mockCycle.mockResolvedValue(cycle({ daysUntilDue: -3 }));
    const tree = await render({ account: card, accounts: [card] });
    expect(texts(tree).some((s) => s.startsWith('Left to pay · was due '))).toBe(true);
  });

  it.each([
    [1, theme.colors.textPrimary],
    [0, theme.colors.expenseText],
  ])(
    'draws what is left to pay %i days before it is due in the right colour',
    async (daysUntilDue, color) => {
      const bill = cycle({ daysUntilDue });
      mockCycle.mockResolvedValue(bill);
      const tree = await render({ account: card, accounts: [card] });
      const values = tree.root
        .findAllByType(Text)
        .filter((t) => [t.props.children].flat().join('') === formatMoney(bill.leftToPayMinor))
        .map((t) => StyleSheet.flatten(t.props.style).color);
      expect(values.at(-1)).toBe(color);
    }
  );

  it('shows a failure when the bill cannot be read, without hiding the flow', async () => {
    mockCycle.mockRejectedValue(new Error('disk'));
    const tree = await render({ account: card, accounts: [card] });
    expect(texts(tree)).toContain('Couldn’t load this card’s bill');
    expect(tree.root.findAll((n) => n.props.accessibilityRole === 'alert').length).toBeGreaterThan(0);
    expect(texts(tree)).toContain('Money in and out');
  });

  it('reads the bill again on Retry', async () => {
    mockCycle.mockRejectedValueOnce(new Error('disk')).mockResolvedValue(cycle());
    const tree = await render({ account: card, accounts: [card] });
    const reads = mockCycle.mock.calls.length;
    await act(async () => button(tree, 'Retry')!.props.onPress());
    expect(mockCycle.mock.calls.length).toBe(reads + 1);
    expect(texts(tree)).not.toContain('Couldn’t load this card’s bill');
    expect(texts(tree)).toContain('Bill');
  });
});

describe('AccountSummarySheet — tracked account', () => {
  const tracked = account({
    type: 'savings',
    investment: {
      investedMinor: 100_000,
      takenOutMinor: 0,
      gainMinor: 20_000,
      valuedAt: '2026-06-01',
      lastValueMinor: 120_000,
    },
    currentBalanceMinor: 120_000,
  });

  it('opens on the value tab with its valuations and next SIP', async () => {
    mockValuations.mockResolvedValue([{ id: 'v1' }]);
    mockRules.mockResolvedValue([
      {
        active: true,
        type: 'transfer',
        toAccountId: 'a1',
        accountId: 'src',
        amountMinor: 5_000,
        nextRunDate: '2099-02-01',
        endDate: null,
      },
      {
        active: true,
        type: 'transfer',
        toAccountId: 'a1',
        accountId: 'src',
        amountMinor: 7_000,
        nextRunDate: '2099-01-01',
        endDate: null,
      },
      {
        active: true,
        type: 'transfer',
        toAccountId: 'a1',
        accountId: 'src',
        amountMinor: 9_000,
        nextRunDate: '2020-01-01',
        endDate: '2020-06-01',
      },
      {
        active: false,
        type: 'transfer',
        toAccountId: 'a1',
        accountId: 'src',
        amountMinor: 1_000,
        nextRunDate: '2098-01-01',
        endDate: null,
      },
    ]);
    const tree = await render({ account: tracked, accounts: [tracked] });
    expect(byId(tree, 'card').props.kind).toBe('Investment');
    expect(has(tree, 'panel')).toBe(true);
    expect(byId(tree, 'panel').props.valuations).toEqual([{ id: 'v1' }]);
    expect(byId(tree, 'panel').props.nextSip).toEqual({
      amountMinor: 7_000,
      date: '2099-01-01',
      fromName: undefined,
    });
  });

  it('offers a retry when value history cannot be read, and recovers without reopening the account', async () => {
    mockValuations.mockRejectedValue(new Error('disk'));
    const tree = await render({ account: tracked, accounts: [tracked] });
    expect(byId(tree, 'panel').props.valuations).toBeNull();
    mockValuations.mockResolvedValue([{ id: 'v1' }]);
    await act(async () => byId(tree, 'panel').props.onRetryHistory());
    expect(byId(tree, 'panel').props.valuations).toEqual([{ id: 'v1' }]);
    expect(byId(tree, 'panel').props.onRetryHistory).toBeUndefined();
  });

  it('opens the value sheet from the panel and reports a save', async () => {
    const onChanged = jest.fn();
    const tree = await render({ account: tracked, accounts: [tracked], onChanged });
    act(() => byId(tree, 'panel').props.onUpdate());
    expect(has(tree, 'value-sheet')).toBe(true);
    expect(tree.root.findByType(ModalSheet).props.visible).toBe(false);
    act(() => byId(tree, 'value-sheet').props.onSaved());
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(has(tree, 'value-sheet')).toBe(false);
    expect(tree.root.findByType(ModalSheet).props.visible).toBe(true);
  });

  it('refreshes historical valuations even if the headline balance and date did not change', async () => {
    mockValuations.mockResolvedValue([{ id: 'v1', valueMinor: 100 }]);
    const tree = await render({ account: tracked, accounts: [tracked] });
    act(() => byId(tree, 'panel').props.onEdit({ id: 'v1' }));
    mockValuations.mockResolvedValue([{ id: 'v1', valueMinor: 200 }]);
    await act(async () => byId(tree, 'value-sheet').props.onSaved());
    expect(byId(tree, 'panel').props.valuations).toEqual([{ id: 'v1', valueMinor: 200 }]);
  });

  it('closes the whole sheet after a value is deleted', async () => {
    const onChanged = jest.fn();
    const onClose = jest.fn();
    const tree = await render({ account: tracked, accounts: [tracked], onChanged, onClose });
    act(() => byId(tree, 'panel').props.onEdit({ id: 'v1' }));
    act(() => byId(tree, 'value-sheet').props.onDeleted());
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('AccountSummarySheet — investing actions', () => {
  const fund = account({
    type: 'savings',
    currentBalanceMinor: 120_000,
    investment: {
      investedMinor: 100_000,
      takenOutMinor: 0,
      gainMinor: 20_000,
      valuedAt: '2026-06-01',
      lastValueMinor: 120_000,
    },
  });

  it('makes Invest the main action of an investment when the caller can start it', async () => {
    const onInvest = jest.fn();
    const onAdd = jest.fn();
    const tree = await render({ account: fund, accounts: [fund], onInvest, onAdd });
    expect(button(tree, 'Transfer from here')).toBeUndefined();
    act(() => button(tree, 'Invest')!.props.onPress());
    expect(onInvest).toHaveBeenCalledWith(fund);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('keeps the old action when no investing action is given', async () => {
    const tree = await render({ account: fund, accounts: [fund] });
    expect(button(tree, 'Transfer from here')).toBeDefined();
    expect(byId(tree, 'panel').props.onWithdraw).toBeUndefined();
    expect(byId(tree, 'panel').props.onAddSip).toBeUndefined();
  });

  it('offers Withdraw and Add a SIP on the value tab, and they act on this investment', async () => {
    const onWithdraw = jest.fn();
    const onAddSip = jest.fn();
    const tree = await render({ account: fund, accounts: [fund], onWithdraw, onAddSip });
    // The panel is stubbed here; what the sheet hands it is what the buttons will call.
    const panel = byId(tree, 'panel').props;
    act(() => panel.onWithdraw());
    act(() => panel.onAddSip());
    expect(onWithdraw).toHaveBeenCalledWith(fund);
    expect(onAddSip).toHaveBeenCalledWith(fund);
  });

  it('never offers investing actions on an ordinary account', async () => {
    const tree = await render({ onInvest: jest.fn(), onWithdraw: jest.fn(), onAddSip: jest.fn() });
    expect(button(tree, 'Invest')).toBeUndefined();
    expect(button(tree, 'Add expense here')).toBeDefined();
  });
});

it('shows a shortfall only on the affected account and respects privacy', async () => {
  const shortfall = {
    accountId: 'a1',
    name: 'Test Bank',
    currency: 'INR',
    date: '2027-02-01',
    availableMinor: 500000,
    dueMinor: 600000,
    amountMinor: 100000,
    canTransfer: true,
  };
  const offers = async (gap: typeof shortfall) =>
    (await render({ shortfall: gap })).root
      .findAllByType(Text)
      .some((t) => t.props.children === 'Review schedule');
  expect(await offers(shortfall)).toBe(true);
  expect(await offers({ ...shortfall, accountId: 'another' })).toBe(false);
  mockHide = true;
  expect(await offers(shortfall)).toBe(false);
});

it('names an archived savings account in Latest, and still treats the entry as savings', async () => {
  mockFlow.mockResolvedValue(flow);
  mockList.mockResolvedValue([{ ...tx('t1'), type: 'transfer', accountId: 'a1', toAccountId: 'old' }]);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      element({
        historyAccounts: [
          account(),
          account({ id: 'old', name: 'Old pot', type: 'savings', archived: true }),
        ],
      })
    );
  });
  mounted.push(tree);
  await act(async () => pickTab(tree, 'latest'));
  expect(byId(tree, 'row').props).toMatchObject({ toAccountName: 'Old pot', savingsTransfer: true });
});

it('opens a Latest entry, and comes back to the sheet when it is closed', async () => {
  mockList.mockResolvedValue([tx('t1')]);
  const tree = await render();
  await pickTab(tree, 'latest');
  act(() => byId(tree, 'row').props.onPress());
  expect(byId(tree, 'entry').props.tx).toEqual(tx('t1'));
  expect(tree.root.findByType(ModalSheet).props.visible).toBe(false);
  act(() => byId(tree, 'entry').props.onClose());
  expect(has(tree, 'entry')).toBe(false);
  expect(tree.root.findByType(ModalSheet).props.visible).toBe(true);
});

it('explains a balance that was corrected by hand, and hides the figure with a savings balance', async () => {
  const bank = account({ correctedMinor: -24_700 });
  expect(byId(await render({ account: bank, accounts: [bank] }), 'card').props.meta).toBe(
    'Corrected by −₹247'
  );
  mockHide = true;
  const saved = account({ type: 'savings', correctedMinor: -24_700 });
  const meta = byId(await render({ account: saved, accounts: [saved] }), 'card').props.meta;
  expect(meta).toBe('Corrected by ₹••••');
});
