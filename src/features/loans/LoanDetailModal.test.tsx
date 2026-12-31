/**
 * The loan detail sheet: which EMI it offers next (and whether that one is overdue or early), what it says when
 * Pay can't work, and that a slow earlier load never overwrites a newer one. Names and figures are made up.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

jest.setTimeout(120000); // cold module loading is slow while the whole suite runs in parallel

const mockGetLoanById = jest.fn(async (..._a: unknown[]) => null as unknown);
const mockGetSchedule = jest.fn(async (..._a: unknown[]) => [] as unknown[]);
const mockListAccounts = jest.fn(async (..._a: unknown[]) => [] as unknown[]);
let mockLastChange: unknown = null;
const mockUndoChange = jest.fn(async (..._a: unknown[]) => {});
const mockUndoCorrection = jest.fn(async (..._a: unknown[]) => {});
const mockPayDue = jest.fn(async (..._a: unknown[]) => ['i1', 'i2']);
const mockUndoMany = jest.fn(async (..._a: unknown[]) => {});
const mockShowUndo = jest.fn();
const mockListCategories = jest.fn(async (..._a: unknown[]) => [] as unknown[]);

jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/db/loans', () => ({
  getLoanById: (...a: unknown[]) => mockGetLoanById(...a),
  getLoanSchedule: (...a: unknown[]) => mockGetSchedule(...a),
  getLoanRateHistory: async () => [],
  getLastLoanChange: async () => mockLastChange,
  undoLoanChange: (...a: unknown[]) => mockUndoChange(...a),
  undoLoanCorrection: (...a: unknown[]) => mockUndoCorrection(...a),
  payDueInstallments: jest.fn((...a: unknown[]) => mockPayDue(...a)),
  undoInstallmentPayments: jest.fn((...a: unknown[]) => mockUndoMany(...a)),
  deleteLoan: jest.fn(),
  restoreLoan: jest.fn(),
}));
jest.mock('@/db/ledger', () => ({
  listAccounts: (...a: unknown[]) => mockListAccounts(...a),
  listCategories: (...a: unknown[]) => mockListCategories(...a),
}));
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), warn: jest.fn(), confirm: jest.fn() } }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
  SheetFooter: ({ children, onMore }: { children: unknown; onMore?: () => void }) =>
    require('react').createElement(require('react-native').View, { testID: 'loan-footer', onMore }, children),
}));
jest.mock('./LoanHero', () => ({
  LoanHero: (p: { title: string; paid: unknown; ends?: string; kicker: string }) =>
    require('react').createElement(require('react-native').View, {
      testID: 'card',
      title: p.title,
      paid: p.paid,
      ends: p.ends,
      kicker: p.kicker,
    }),
}));
jest.mock('@/components/SettingsRow', () => ({
  SettingsRow: (p: { label: string; sub?: string; onPress?: () => void }) =>
    require('react').createElement(require('react-native').View, {
      testID: `row-${p.label}`,
      sub: p.sub,
      onPress: p.onPress,
    }),
}));
jest.mock('@/components/SegmentedControl', () => ({ SegmentedControl: () => null }));
jest.mock('@/components/ActionSheet', () => ({
  ActionList: (props: unknown) =>
    require('react').createElement(require('react-native').View, {
      testID: 'loan-actions',
      ...(props as object),
    }),
}));
jest.mock('./AssetModal', () => ({ AssetModal: () => null }));
jest.mock('./EditLoanModal', () => ({ EditLoanModal: () => null }));
jest.mock('./AccountModal', () => ({ AccountModal: () => null }));
jest.mock('@/features/profile/AddAccountModal', () => ({ AddAccountModal: () => null }));
jest.mock('./RateChangeModal', () => ({ RateChangeModal: () => null }));
jest.mock('./PrepayModal', () => ({ PrepayModal: () => null }));
jest.mock('./PayInstallmentSheet', () => ({ PayInstallmentSheet: () => null }));
jest.mock('./LoanSchedule', () => ({ LoanSchedule: () => null }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: () => null, Path: () => null }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

import { ModalSheet } from '@/components/ModalSheet';
import { PayInstallmentSheet } from './PayInstallmentSheet';
import { AccountModal } from './AccountModal';
import { EditLoanModal } from './EditLoanModal';
import { AddAccountModal } from '@/features/profile/AddAccountModal';
import { deleteLoan, payDueInstallments, undoInstallmentPayments } from '@/db/loans';
import { PrepayModal } from './PrepayModal';
import { RateChangeModal } from './RateChangeModal';
import { showAlert } from '@/components/AppDialog';
import { theme } from '@/constants/theme';
import { LoanDetailModal } from './LoanDetailModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import { formatMoney } from '@/lib/money';
import { toLocalIsoDate, addDaysToIsoDate } from '@/lib/date';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import type { Loan, LoanPayment } from '@/types';

const todayIso = toLocalIsoDate(new Date());

const makeLoan = (id: string, counterparty: string, over: Partial<Loan> = {}): Loan =>
  ({
    id,
    counterparty,
    direction: 'borrowed',
    rateType: 'fixed',
    status: 'active',
    interestRateAnnualBp: 900,
    principalMinor: 1_200_000,
    outstandingPrincipalMinor: 900_000,
    emiAmountMinor: 100_000,
    startDate: '2026-01-01',
    linkedAccountId: null,
    assetValueMinor: null,
    assetLabel: null,
    ...over,
  }) as Loan;

const installment = (n: number, dueDate: string, status: LoanPayment['status'] = 'pending'): LoanPayment =>
  ({
    id: `i${n}`,
    loanId: 'l1',
    installmentNumber: n,
    dueDate,
    emiAmountMinor: 100_000,
    principalComponentMinor: 80_000,
    interestComponentMinor: 20_000,
    status,
  }) as LoanPayment;

const account = { id: 'a1', name: 'Test Bank', type: 'bank', currency: 'INR' };
const cat = (id: string, name: string, kind: string) => ({ id, name, kind, isSystem: true });
const emiCategories = [cat('c1', 'Loan EMI', 'expense'), cat('c2', 'Loan Repayment', 'income')];

const mounted: ReactTestRenderer[] = [];
const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
const payButton = (t: ReactTestRenderer) =>
  t.root.findAllByType(PrimaryButton).filter((n) => n.props.title !== 'Add an account')[0];

async function render(loan: Loan = makeLoan('l1', 'Test Lender')) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<LoanDetailModal loan={loan} onClose={jest.fn()} onChanged={jest.fn()} />);
  });
  mounted.push(tree);
  return tree;
}

function setup(schedule: LoanPayment[], over: { accounts?: unknown[]; categories?: unknown[] } = {}) {
  mockGetLoanById.mockImplementation(async () => makeLoan('l1', 'Test Lender'));
  mockGetSchedule.mockImplementation(async () => schedule);
  mockListAccounts.mockImplementation(async () => over.accounts ?? [account]);
  mockListCategories.mockImplementation(async () => over.categories ?? emiCategories);
}

afterEach(() => {
  act(() => mounted.splice(0).forEach((t) => t.unmount()));
});

describe('next installment', () => {
  it('flags an installment already past due as overdue and offers it as an on-time payment', async () => {
    const due = addDaysToIsoDate(todayIso, -5);
    setup([
      installment(1, '2026-01-01', 'paid'),
      installment(2, due),
      installment(3, addDaysToIsoDate(due, 30)),
    ]);
    const tree = await render();
    const shown = texts(tree);
    expect(shown).toContain(`${weekdayDayMonthMaybeYear(due)} · overdue`);
    const line = tree.root
      .findAllByType(Text)
      .find((t) => t.props.children === `${weekdayDayMonthMaybeYear(due)} · overdue`)!;
    expect(StyleSheet.flatten(line.props.style).color).toBe(theme.colors.expenseText);
    expect(tree.root.findByProps({ testID: 'card' }).props.paid).toEqual({ figure: '1 of 3' });
    expect(payButton(tree).props.title).toBe(`Record EMI 2 · ${formatMoney(100_000)}`);
    expect(payButton(tree).props.disabled).toBe(false);
  });

  it('offers a future installment as paying early, not overdue', async () => {
    const due = addDaysToIsoDate(todayIso, 10);
    setup([installment(1, due)]);
    const tree = await render();
    expect(texts(tree)).toContain(weekdayDayMonthMaybeYear(due));
    expect(texts(tree).some((t) => t.includes('overdue'))).toBe(false);
    expect(payButton(tree).props.title).toBe(`Record EMI 1 · ${formatMoney(100_000)} · early`);
  });

  it('picks the lowest-numbered unpaid installment even when the schedule is out of order', async () => {
    setup([
      installment(3, addDaysToIsoDate(todayIso, 40)),
      installment(2, addDaysToIsoDate(todayIso, 10)),
      installment(1, '2026-01-01', 'paid'),
    ]);
    const tree = await render();
    expect(payButton(tree).props.title).toBe(`Record EMI 2 · ${formatMoney(100_000)} · early`);
  });

  it('says none are left and offers no pay button once every installment is paid', async () => {
    setup([installment(1, '2026-01-01', 'paid'), installment(2, '2026-02-01', 'paid')]);
    mockGetLoanById.mockResolvedValueOnce(
      makeLoan('l1', 'Test Lender', { status: 'closed', outstandingPrincipalMinor: 0 })
    );
    const tree = await render();
    expect(texts(tree)).toContain('None left');
    expect(tree.root.findByProps({ testID: 'card' }).props.paid).toEqual({ figure: '2 of 2' });
    expect(tree.root.findAllByType(PrimaryButton)).toHaveLength(0);
  });
});

describe('when paying cannot work', () => {
  it('disables Pay and explains when the built-in EMI category is missing', async () => {
    setup([installment(1, addDaysToIsoDate(todayIso, 3))], {
      categories: [cat('x', 'Groceries', 'expense')],
    });
    const tree = await render();
    expect(payButton(tree).props.disabled).toBe(true);
    expect(texts(tree).some((t) => t.includes('The built-in “Loan EMI” category is missing'))).toBe(true);
  });

  it('uses the repayment category for a loan you lent, never an expense one', async () => {
    const lent = makeLoan('l1', 'Test Borrower', { direction: 'lent' });
    mockGetLoanById.mockImplementation(async () => lent);
    mockGetSchedule.mockImplementation(async () => [installment(1, addDaysToIsoDate(todayIso, 3))]);
    mockListAccounts.mockImplementation(async () => [account]);
    // Only the expense-kind "Loan EMI" exists: a lent loan must not fall back to it.
    mockListCategories.mockImplementation(async () => [cat('c1', 'Loan EMI', 'expense')]);
    const tree = await render(lent);
    expect(payButton(tree).props.disabled).toBe(true);
    expect(texts(tree).some((t) => t.includes('“Loan Repayment” category is missing'))).toBe(true);
  });

  it('disables Pay and asks for an account when there are none', async () => {
    setup([installment(1, addDaysToIsoDate(todayIso, 3))], { accounts: [] });
    const tree = await render();
    expect(payButton(tree).props.disabled).toBe(true);
    expect(texts(tree)).toContain('Add an account first to record payments against this loan.');
    expect(tree.root.findAllByType(PrimaryButton).map((n) => n.props.title)).toContain('Add an account');
  });

  it('asks for no account on a closed loan, which takes no more payments', async () => {
    setup([installment(1, todayIso, 'paid')], { accounts: [] });
    mockGetLoanById.mockImplementation(async () => makeLoan('l1', 'Test Lender', { status: 'closed' }));
    const tree = await render(makeLoan('l1', 'Test Lender', { status: 'closed' }));
    expect(tree.root.findAllByType(PrimaryButton).map((n) => n.props.title)).not.toContain('Add an account');
  });

  it('opens Add account from the EMI account row when there is none to pick, else the picker', async () => {
    const tapRow = async (tree: ReactTestRenderer) =>
      act(async () => tree.root.findByProps({ testID: 'row-EMI account' }).props.onPress());
    setup([installment(1, todayIso)], { accounts: [] });
    const none = await render();
    await tapRow(none);
    expect(none.root.findAllByType(AddAccountModal)).toHaveLength(1);
    expect(none.root.findAllByType(AccountModal)).toHaveLength(0);
    setup([installment(1, todayIso)]);
    const some = await render();
    await tapRow(some);
    expect(some.root.findAllByType(AccountModal)).toHaveLength(1);
  });

  it('says nothing about future payments on a closed loan', async () => {
    setup([installment(1, todayIso, 'paid')], { categories: [] });
    const closed = makeLoan('l1', 'Test Lender', { status: 'closed', linkedAccountId: 'gone' });
    mockGetLoanById.mockImplementation(async () => closed);
    const shown = texts(await render(closed)).join(' ');
    expect(shown).not.toContain('original account is unavailable');
    expect(shown).not.toContain('category is missing');
  });

  it('keeps the Pay button’s own words, turned off, while the loan is being deleted', async () => {
    setup([installment(1, todayIso)]);
    (deleteLoan as jest.Mock).mockImplementationOnce(() => new Promise(() => {}));
    const tree = await render();
    const title = payButton(tree).props.title;
    await act(async () => tree.root.findByProps({ testID: 'loan-footer' }).props.onMore());
    const actions = tree.root.findByProps({ testID: 'loan-actions' }).props;
    act(() => actions.items.find((i: { key: string }) => i.key === 'delete').onPress());
    act(() => actions.onClose());
    const buttons = (showAlert as jest.Mock).mock.calls.at(-1)![2];
    await act(async () => {
      buttons[1].onPress();
    });
    expect(payButton(tree).props).toMatchObject({ title, disabled: true });
  });

  it('warns when the loan account was deleted and names the fallback account', async () => {
    mockGetLoanById.mockImplementation(async () =>
      makeLoan('l1', 'Test Lender', { linkedAccountId: 'gone' })
    );
    mockGetSchedule.mockImplementation(async () => [installment(1, addDaysToIsoDate(todayIso, 3))]);
    mockListAccounts.mockImplementation(async () => [account]);
    mockListCategories.mockImplementation(async () => emiCategories);
    const tree = await render();
    expect(
      texts(tree).some((t) => t.includes('original account is unavailable') && t.includes('Test Bank'))
    ).toBe(true);
  });

  it('shows the load error instead of silently leaving figures blank', async () => {
    mockGetLoanById.mockImplementation(async () => {
      throw new Error('disk unavailable');
    });
    mockGetSchedule.mockImplementation(async () => []);
    mockListAccounts.mockImplementation(async () => []);
    mockListCategories.mockImplementation(async () => []);
    const tree = await render();
    expect(texts(tree)).toEqual(
      expect.arrayContaining(['Couldn’t load the latest details', 'disk unavailable'])
    );
    // Nothing is still on its way, so nothing says it is loading.
    expect(texts(tree).filter((t) => t.startsWith('Loading'))).toEqual([]);
  });
});

describe('stale loads', () => {
  it('ignores a slow earlier load that finishes after a newer one', async () => {
    let releaseOld!: () => void;
    const oldGate = new Promise<void>((r) => (releaseOld = r));
    mockGetLoanById.mockImplementation(async (id: unknown) => {
      if (id === 'l1') {
        await oldGate;
        return makeLoan('l1', 'Old Lender');
      }
      return makeLoan('l2', 'New Lender');
    });
    mockGetSchedule.mockImplementation(async () => []);
    mockListAccounts.mockImplementation(async () => [account]);
    mockListCategories.mockImplementation(async () => emiCategories);

    let tree!: ReactTestRenderer;
    const el = (loan: Loan) => <LoanDetailModal loan={loan} onClose={jest.fn()} onChanged={jest.fn()} />;
    await act(async () => {
      tree = create(el(makeLoan('l1', 'Old Lender')));
    });
    mounted.push(tree);
    // The caller switches to another loan while the first fetch is still in flight.
    await act(async () => tree.update(el(makeLoan('l2', 'New Lender'))));
    expect(tree.root.findByProps({ testID: 'card' }).props.title).toBe('New Lender');

    await act(async () => {
      releaseOld();
    });
    expect(tree.root.findByProps({ testID: 'card' }).props.title).toBe('New Lender');
  });
});

it('shows loan actions inside the existing sheet and returns to its overview', async () => {
  setup([installment(1, addDaysToIsoDate(todayIso, 10))]);
  const tree = await render();
  await act(async () => tree.root.findByProps({ testID: 'loan-footer' }).props.onMore());
  const actions = tree.root.findByProps({ testID: 'loan-actions' });
  expect(actions.props.items.map((item: { label: string }) => item.label)).toContain('Delete loan');
  expect(tree.root.findAllByProps({ testID: 'card' })).toHaveLength(0);
  expect(payButton(tree).props.title).toBe('Back to loan');
  // A short list of actions keeps its own height rather than stretching to the tallest page.
  expect(tree.root.findByType(ModalSheet).props.flowHeight).toBe('own');
  await act(async () => payButton(tree).props.onPress());
  expect(tree.root.findByType(ModalSheet).props.flowHeight).toBe('shared');
  expect(tree.root.findAllByProps({ testID: 'loan-actions' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'card' }).length).toBeGreaterThan(0);
});

it('takes the long schedule out of the height the other pages open at', async () => {
  setup([installment(1, addDaysToIsoDate(todayIso, 10))]);
  const tree = await render();
  expect(tree.root.findByType(ModalSheet).props.flowHeight).toBe('shared');
  const schedule = tree.root.find(
    (n) =>
      n.props.accessibilityRole === 'tab' &&
      typeof n.props.onPress === 'function' &&
      n.findAllByType(Text).some((t) => t.props.children === 'Schedule')
  );
  await act(async () => schedule.props.onPress());
  expect(tree.root.findByType(ModalSheet).props.flowHeight).toBe('own');
});

it('shows only the payment popup and restores the loan when it closes', async () => {
  setup([installment(1, todayIso)]);
  const tree = await render();
  expect(tree.root.findByType(ModalSheet).props.visible).toBe(true);
  act(() => payButton(tree).props.onPress());
  expect(tree.root.findByType(ModalSheet).props.visible).toBe(false);
  act(() => tree.root.findByType(PayInstallmentSheet).props.onClose());
  expect(tree.root.findByType(ModalSheet).props.visible).toBe(true);
});

it('shows the repayment progress and payoff month on the loan card, not as separate blocks', async () => {
  setup([{ ...installment(1, addDaysToIsoDate(todayIso, 10)), outstandingAfterMinor: 0 }]);
  const tree = await render();
  const card = tree.root.findByProps({ testID: 'card' }).props;
  expect(card.paid).toEqual({ figure: '0 of 1' });
  expect(card.ends).toMatch(/^Debt-free /);
  const labels = tree.root
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().join(''))
    .join(' | ');
  expect(labels).not.toContain('EMIs paid');
  expect(labels).not.toContain('Debt-free in');
});

it('does not flash a paid-off EMI or zero interest while the schedule is still loading', async () => {
  let release!: (value: unknown[]) => void;
  mockGetSchedule.mockImplementationOnce(
    () =>
      new Promise<unknown[]>((resolve) => {
        release = resolve;
      })
  );
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <LoanDetailModal loan={makeLoan('loading', 'Loading loan')} onClose={jest.fn()} onChanged={jest.fn()} />
    );
  });
  const labels = tree.root
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().join(''))
    .join(' ');
  expect(labels).toContain('Loading…');
  expect(labels).not.toContain('None left');
  expect(labels).not.toContain('Add an account first');
  await act(async () => {
    release([]);
  });
  act(() => tree.unmount());
});

it.each([false, true])(
  'keeps the recorded EMI in its confirmation while refreshing (last=%s)',
  async (last) => {
    setup([installment(1, todayIso), ...(last ? [] : [installment(2, addDaysToIsoDate(todayIso, 30))])]);
    const tree = await render();
    act(() => payButton(tree).props.onPress());
    mockGetSchedule.mockResolvedValueOnce(
      last
        ? [installment(1, todayIso, 'paid')]
        : [installment(1, todayIso, 'paid'), installment(2, addDaysToIsoDate(todayIso, 30))]
    );
    await act(async () => tree.root.findByType(PayInstallmentSheet).props.onPaid());
    expect(tree.root.findByType(PayInstallmentSheet).props.installment.id).toBe('i1');
    expect(tree.root.findByType(ModalSheet).props.visible).toBe(false);
    act(() => tree.root.findByType(PayInstallmentSheet).props.onClose());
    expect(tree.root.findByType(ModalSheet).props.visible).toBe(true);
  }
);

it('provides a retry after a detail-load failure', async () => {
  setup([installment(1, todayIso)]);
  mockGetLoanById.mockRejectedValueOnce(new Error('disk unavailable'));
  const tree = await render();
  const retry = tree.root.findAllByType(PrimaryButton).find((b) => b.props.title === 'Retry');
  expect(retry).toBeDefined();
  await act(async () => retry!.props.onPress());
  expect(texts(tree)).not.toContain('Couldn’t load the latest details');
});

it('identifies an outstanding loan with no schedule as incomplete', async () => {
  setup([]);
  const tree = await render();
  expect(texts(tree)).toContain('Schedule unavailable');
  expect(texts(tree)).not.toContain('None left');
});

it('allows recording an overdue EMI on a defaulted loan', async () => {
  setup([installment(1, addDaysToIsoDate(todayIso, -5))]);
  const loan = makeLoan('l1', 'Test Lender', { status: 'defaulted' });
  mockGetLoanById.mockResolvedValueOnce(loan);
  const tree = await render(loan);
  expect(payButton(tree).props.disabled).toBe(false);
});

it('clears the old child payment when another loan opens while its details are loading', async () => {
  setup([installment(1, todayIso)]);
  const tree = await render();
  act(() => payButton(tree).props.onPress());
  let release!: (loan: Loan) => void;
  mockGetLoanById.mockImplementationOnce(() => new Promise<Loan>((r) => (release = r)));
  const nextLoan = makeLoan('l2', 'Another lender');
  await act(async () =>
    tree.update(<LoanDetailModal loan={nextLoan} onClose={jest.fn()} onChanged={jest.fn()} />)
  );
  expect(tree.root.findAllByType(PayInstallmentSheet)).toHaveLength(0);
  expect(tree.root.findByProps({ testID: 'card' }).props.title).toBe('Another lender');
  await act(async () => release(nextLoan));
});

it('opens the payment when it is asked for after the loan is already open, and only once', async () => {
  setup([installment(1, todayIso)]);
  const loan = makeLoan('l1', 'Test Lender');
  const tree = await render(loan);
  expect(tree.root.findAllByType(PayInstallmentSheet)).toHaveLength(0);
  const asked = <LoanDetailModal loan={loan} startWithPay onClose={jest.fn()} onChanged={jest.fn()} />;
  await act(async () => tree.update(asked));
  expect(tree.root.findByType(PayInstallmentSheet).props.installment.id).toBe('i1');
  await act(async () => tree.root.findByType(PayInstallmentSheet).props.onClose());
  expect(tree.root.findAllByType(PayInstallmentSheet)).toHaveLength(0);
});

describe('past EMIs that were never recorded', () => {
  const PAST = ['2026-01-05', '2026-02-05', '2026-03-05'];
  type Button = { text: string; onPress: () => void };
  const lastAlert = () => (showAlert as jest.Mock).mock.calls.at(-1)! as [string, string, Button[]];
  const press = (text: string) =>
    act(async () =>
      lastAlert()[2]
        .find((b) => b.text === text)!
        .onPress()
    );
  async function open(action: 'prepay' | 'rate', loan: Loan, past = PAST) {
    setup([
      ...past.map((date, i) => installment(i + 1, date)),
      installment(past.length + 1, addDaysToIsoDate(todayIso, 10)),
    ]);
    mockGetLoanById.mockImplementation(async () => loan);
    const tree = await render(loan);
    await act(async () => tree.root.findByProps({ testID: 'loan-footer' }).props.onMore());
    const { items } = tree.root.findByProps({ testID: 'loan-actions' }).props;
    await act(async () => items.find((i: { key: string }) => i.key === action).onPress());
    return tree;
  }

  it('can all be marked paid on the way to a prepayment, then undone together', async () => {
    const tree = await open('prepay', makeLoan('l1', 'Test Lender'));
    expect(lastAlert()[0]).toBe('Record past EMIs first');
    expect(tree.root.findAllByType(PrepayModal)).toHaveLength(0);
    await press('Mark all 3 paid');
    expect(lastAlert()[0]).toBe('Mark 3 EMIs paid?');
    expect(lastAlert()[1]).toContain(formatMoney(300_000));
    await press('Mark all paid');
    expect(payDueInstallments).toHaveBeenCalledWith('l1', {
      accountId: 'a1',
      categoryId: 'c1',
      today: '2026-03-05',
    });
    await mockShowUndo.mock.calls.at(-1)![1]();
    expect(undoInstallmentPayments).toHaveBeenCalledWith(['i1', 'i2']);
  });

  it('opens the one EMI when only one is missing, and the prepayment when none is', async () => {
    const one = await open('prepay', makeLoan('l1', 'Test Lender'), PAST.slice(0, 1));
    await press('Record EMI');
    expect(one.root.findAllByType(PayInstallmentSheet)).toHaveLength(1);
    const none = await open('prepay', makeLoan('l1', 'Test Lender'), []);
    expect(none.root.findAllByType(PrepayModal)).toHaveLength(1);
  });

  it('says why they could not be recorded and leaves the loan open', async () => {
    jest.mocked(payDueInstallments).mockRejectedValueOnce(new Error('database is locked'));
    const tree = await open('prepay', makeLoan('l1', 'Test Borrower', { direction: 'lent' }));
    await press('Record all 3');
    expect(lastAlert()[0]).toBe('Record 3 EMIs received?');
    await press('Record all');
    expect(lastAlert()).toEqual(['Couldn’t record them', 'database is locked']);
    expect(tree.root.findByType(LoanDetailModal).props.onClose).not.toHaveBeenCalled();
  });

  it('records only the ones before a new rate’s date', async () => {
    const tree = await open('rate', makeLoan('l1', 'Test Lender', { rateType: 'floating' }));
    const modal = tree.root.findByType(RateChangeModal).props;
    expect(modal.onAddAccount).toBeUndefined();
    await act(async () => modal.onRecordAll(modal.unpaid.slice(0, 2)));
    await press('Mark all paid');
    expect(payDueInstallments).toHaveBeenLastCalledWith(
      'l1',
      expect.objectContaining({ today: '2026-02-05' })
    );
  });

  it('asks for an account first when a new rate finds none', async () => {
    const loan = makeLoan('l1', 'Test Lender', { rateType: 'floating' });
    setup([installment(1, PAST[0])], { accounts: [] });
    mockGetLoanById.mockImplementation(async () => loan);
    const tree = await render(loan);
    await act(async () => tree.root.findByProps({ testID: 'loan-footer' }).props.onMore());
    const { items } = tree.root.findByProps({ testID: 'loan-actions' }).props;
    await act(async () => items.find((i: { key: string }) => i.key === 'rate').onPress());
    const modal = tree.root.findByType(RateChangeModal).props;
    expect(modal.onRecordAll).toBeUndefined();
    await act(async () => modal.onAddAccount());
    expect(tree.root.findAllByType(AddAccountModal)).toHaveLength(1);
    expect(tree.root.findAllByType(RateChangeModal)).toHaveLength(0);
  });
});

describe('putting a loan right', () => {
  const change = (over: object = {}) => ({
    id: 'ch1',
    kind: 'prepayment',
    date: '2026-12-01',
    amountMinor: 5_000_000,
    blockedReason: null,
    ...over,
  });
  const actions = async (tree: ReactTestRenderer) => {
    await act(async () => tree.root.findByProps({ testID: 'loan-footer' }).props.onMore());
    return tree.root.findByProps({ testID: 'loan-actions' }).props.items as {
      key: string;
      label: string;
      onPress: () => void;
    }[];
  };
  const lastAlert = () => (showAlert as jest.Mock).mock.calls.at(-1)!;
  const answer = (at: number) => act(async () => lastAlert()[2][at].onPress());
  beforeEach(() => {
    jest.clearAllMocks();
    mockLastChange = null;
    setup([installment(1, addDaysToIsoDate(todayIso, 10))]);
  });
  afterEach(() => (mockLastChange = null));

  it.each([
    [change(), `Undo ${formatMoney(5_000_000)} prepayment`, 'Undo this prepayment?'],
    [change({ amountMinor: null }), 'Undo last prepayment', 'Undo this prepayment?'],
    [
      change({ kind: 'correction', amountMinor: null }),
      'Undo last edit of EMI or balance',
      'Undo this edit?',
    ],
  ])('offers to undo the latest change, above Delete, and asks first (%#)', async (last, label, title) => {
    mockLastChange = last;
    const tree = await render();
    const items = await actions(tree);
    expect(items.map((i) => i.key).slice(-2)).toEqual(['undo-change', 'delete']);
    expect(items.at(-2)!.label).toBe(label);
    act(() => items.at(-2)!.onPress());
    expect(lastAlert()[0]).toBe(title);
    expect(mockUndoChange).not.toHaveBeenCalled();
    const loads = mockGetLoanById.mock.calls.length;
    await answer(1);
    expect(mockUndoChange).toHaveBeenCalledWith('l1', 'ch1');
    expect(mockGetLoanById.mock.calls.length).toBe(loads + 1);
  });

  it('says why a change can’t be undone now, and when undoing it fails', async () => {
    mockLastChange = change({ blockedReason: 'EMIs were recorded after it.' });
    const blocked = await render();
    (await actions(blocked)).find((i) => i.key === 'undo-change')!.onPress();
    expect(lastAlert()).toEqual(['Can’t undo it now', 'EMIs were recorded after it.']);
    mockLastChange = change();
    mockUndoChange.mockRejectedValueOnce(new Error('disk full'));
    const failing = await render();
    (await actions(failing)).find((i) => i.key === 'undo-change')!.onPress();
    await answer(1);
    expect(lastAlert()).toEqual(['Couldn’t undo', 'disk full']);
  });

  it('marks every due EMI paid after asking, stays open on the new figures, and undoes them together', async () => {
    const first = addDaysToIsoDate(todayIso, -31);
    setup([installment(1, first), installment(2, todayIso), installment(3, addDaysToIsoDate(todayIso, 30))]);
    const onClose = jest.fn();
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <LoanDetailModal loan={makeLoan('l1', 'Bank')} onClose={onClose} onChanged={jest.fn()} />
      );
    });
    mounted.push(tree);
    const all = tree.root.findAllByProps({ label: 'Mark all 2 due EMIs paid, on their due dates' })[0];
    act(() => all.props.onPress());
    expect(lastAlert()[0]).toBe('Mark 2 EMIs paid?');
    expect(lastAlert()[1]).toContain(`${formatMoney(200_000)} in all from Test Bank`);
    await answer(1);
    expect(mockPayDue).toHaveBeenCalledWith('l1', { accountId: 'a1', categoryId: 'c1', today: todayIso });
    expect(onClose).not.toHaveBeenCalled();
    expect(mockShowUndo).toHaveBeenCalledWith('Marked 2 EMIs paid', expect.any(Function));
    const loads = mockGetLoanById.mock.calls.length;
    await act(async () => mockShowUndo.mock.calls[0][1]());
    expect(mockUndoMany).toHaveBeenCalledWith(['i1', 'i2']);
    expect(mockGetLoanById.mock.calls.length).toBe(loads + 1);
  });

  it('offers no catching up for a single due EMI, and says when it fails for several', async () => {
    setup([installment(1, todayIso)]);
    const one = await render();
    expect(one.root.findAll((n) => /^Mark all/.test(String(n.props.label)))).toHaveLength(0);
    setup([installment(1, addDaysToIsoDate(todayIso, -31)), installment(2, todayIso)]);
    mockPayDue.mockRejectedValueOnce(new Error('disk full'));
    const two = await render();
    act(() => two.root.findAll((n) => /^Mark all/.test(String(n.props.label)))[0].props.onPress());
    await answer(1);
    expect(lastAlert()).toEqual(['Couldn’t record them', 'disk full']);
    expect(mockShowUndo).not.toHaveBeenCalled();
  });

  it('opens the edit with how many EMIs are due, then offers Undo over the open loan', async () => {
    setup([installment(1, todayIso)]);
    const tree = await render();
    const items = await actions(tree);
    await act(async () => items.find((i) => i.key === 'correct')!.onPress());
    const edit = tree.root.findByType(EditLoanModal);
    expect(edit.props.dueCount).toBe(1);
    const saved = { loanId: 'l1', previousName: 'Old', changeId: null };
    await act(async () => edit.props.onDone(saved));
    expect(tree.root.findAllByType(EditLoanModal)).toHaveLength(0);
    expect(tree.root.findByType(ModalSheet).props.visible).toBe(true);
    expect(mockShowUndo).toHaveBeenCalledWith('Loan updated', expect.any(Function));
    await act(async () => mockShowUndo.mock.calls[0][1]());
    expect(mockUndoCorrection).toHaveBeenCalledWith(saved);
  });
});
