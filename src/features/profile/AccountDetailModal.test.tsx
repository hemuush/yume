/**
 * The usage check on the account sheet: while it runs we say so, when it fails we offer Archive (never Delete,
 * since we can't tell whether there is history), and a loaded sheet shows the amounts in whole units. Made-up accounts.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(120000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
  SheetLink: ({ label }: { label: string }) =>
    require('react').createElement(require('react-native').Text, null, `link:${label}`),
}));
jest.mock('@/features/shared/DraftFigure', () => ({
  DraftFigure: (p: { title: string; kicker: string; figure?: string; meta?: string }) =>
    require('react').createElement(require('react-native').View, { testID: 'draft', ...p }),
}));
jest.mock('@/components/FormInput', () => ({ FormInput: () => null }));
jest.mock('@/components/Chip', () => ({ Chip: () => null }));
jest.mock('@/components/PrimaryButton', () => ({ PrimaryButton: () => null }));
jest.mock('@/components/ToggleSwitch', () => ({ ToggleSwitch: () => null }));
jest.mock('@/components/AmountField', () => ({
  AmountField: ({ label, value }: { label: string; value: string }) =>
    require('react').createElement(require('react-native').Text, null, `field:${label}=${value}`),
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('./SetBalanceSheet', () => ({ SetBalanceSheet: () => null }));
const mockRemoveCorrection = jest.fn(async (..._a: unknown[]) => {});
const mockRestoreCorrection = jest.fn(async (..._a: unknown[]) => {});
jest.mock('@/db/balanceCorrections', () => ({
  removeBalanceCorrection: (...a: unknown[]) => mockRemoveCorrection(...a),
  restoreBalanceCorrection: (...a: unknown[]) => mockRestoreCorrection(...a),
}));
jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), warn: jest.fn(), confirm: jest.fn() } }));

const mockCount = jest.fn();
const mockHasRecords = jest.fn(async (..._a: unknown[]) => false);
const mockRuleCounts = jest.fn(async () => ({ active: 0, paused: 0 }));
const mockUpdate = jest.fn();
const mockListAccounts = jest.fn(async () => []);
jest.mock('@/db/ledger', () => ({
  updateAccount: (...a: unknown[]) => mockUpdate(...a),
  listAccounts: () => mockListAccounts(),
  archiveAccount: jest.fn(),
  unarchiveAccount: jest.fn(),
  deleteAccount: jest.fn(),
  restoreAccount: jest.fn(),
  getAccountTransactionCount: (...a: unknown[]) => mockCount(...a),
  getAccountRuleCounts: () => mockRuleCounts(),
  accountHasRecords: (...a: unknown[]) => mockHasRecords(...a),
}));

import { showAlert } from '@/components/AppDialog';
import { AccountDetailModal } from './AccountDetailModal';
import { SetBalanceSheet } from './SetBalanceSheet';
import type { Account } from '@/types';

const account = (over: Partial<Account> = {}): Account =>
  ({
    id: 'acc-1',
    name: 'Rainy day',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 1_250_000,
    currentBalanceMinor: 1_250_000,
    creditLimitMinor: null,
    statementDay: null,
    dueDay: null,
    archived: false,
    investment: null,
    ...over,
  }) as Account;

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

async function render(acc = account()) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<AccountDetailModal account={acc} onClose={jest.fn()} onChanged={jest.fn()} />);
  });
  return tree;
}

beforeEach(() => mockCount.mockReset());

it('keeps a savings account’s starting balance out of the form while amounts are hidden', async () => {
  mockCount.mockResolvedValue(0);
  const { AmountField } = require('@/components/AmountField');
  const fields = (tree: ReactTestRenderer) => tree.root.findAllByType(AmountField).map((n) => n.props.value);
  expect(fields(await render(account({ type: 'savings' })))).toContain('12500');
  mockHide = true;
  try {
    const tree = await render(account({ type: 'savings' }));
    expect(fields(tree)).toEqual([]);
    expect(texts(tree)).toContain('Show amounts to change what it started with.');
    // An everyday account is never hidden.
    expect(fields(await render())).toContain('12500');
  } finally {
    mockHide = false;
  }
});

describe('AccountDetailModal usage check', () => {
  it('warns about pausing recurring entries when their count cannot load', async () => {
    mockCount.mockResolvedValue(3);
    mockRuleCounts.mockRejectedValueOnce(new Error('read failed'));
    const tree = await render();
    const archive = tree.root.find((node) => node.props.label === 'Archive account · 3 entries');
    await act(async () => archive.props.onPress());
    expect(showAlert).toHaveBeenCalledWith(
      'Archive “Rainy day”?',
      expect.stringContaining('Any scheduled entries on this account will pause'),
      expect.any(Array)
    );
  });

  it('says it is checking while the count is pending', async () => {
    mockCount.mockReturnValue(new Promise(() => {}));
    const tree = await render();
    expect(texts(tree)).toContain('Checking usage…');
  });

  it('offers Archive, not Delete, and stops saying "Checking usage…" when the check fails', async () => {
    mockCount.mockRejectedValue(new Error('db locked'));
    const t = texts(await render());
    expect(t).not.toContain('Checking usage…');
    expect(t.some((s) => s.startsWith('Couldn’t check whether this account has entries'))).toBe(true);
    expect(t).toContain('link:Archive account');
    expect(t).not.toContain('link:Delete account');
  });

  it('offers Delete for an unused account and Archive for one with entries', async () => {
    mockCount.mockResolvedValue(0);
    expect(texts(await render())).toContain('link:Delete account');
    mockCount.mockResolvedValue(3);
    expect(texts(await render())).toContain('link:Archive account · 3 entries');
  });

  it('fills the opening balance in whole units', async () => {
    mockCount.mockResolvedValue(0);
    expect(texts(await render())).toContain('field:Opening balance=12500');
  });
});

describe('AccountDetailModal investments', () => {
  const tracked = (over = {}) =>
    account({
      type: 'savings',
      investment: {
        investedMinor: 100,
        takenOutMinor: 0,
        gainMinor: 0,
        valuedAt: null,
        lastValueMinor: null,
        kind: 'gold',
        fundingAccountId: null,
        ...over,
      },
    });
  const press = async (tree: ReactTestRenderer, label: string) =>
    act(async () =>
      tree.root.find((n) => typeof n.type === 'function' && n.props.label === label).props.onPress()
    );
  const saveButton = (tree: ReactTestRenderer) =>
    tree.root.find((n) => typeof n.type === 'function' && n.props.title === 'Save changes');

  beforeEach(() => {
    mockCount.mockResolvedValue(0);
    mockUpdate.mockReset().mockResolvedValue({});
    jest.requireMock('@/components/AppDialog').showAlert.mockReset();
  });

  it('opens a tracked savings account as an Investment with its kind selected', async () => {
    const tree = await render(tracked());
    const chips = tree.root.findAll((n) => typeof n.type === 'function' && n.props.label === 'Investment');
    expect(chips[0].props.active).toBe(true);
    expect(tree.root.find((n) => typeof n.type === 'function' && n.props.label === 'Gold').props.active).toBe(
      true
    );
  });

  it('leads with the type, and moves the picked kind to a different one', async () => {
    const tree = await render(tracked());
    const active = (label: string) =>
      tree.root.find((n) => typeof n.type === 'function' && n.props.label === label).props.active;
    const draft = () => tree.root.findAllByProps({ testID: 'draft' })[0].props;
    expect(draft().kicker).toBe('Investment');
    await press(tree, 'Mutual fund');
    expect([active('Gold'), active('Mutual fund')]).toEqual([false, true]);
    await press(tree, 'Savings');
    expect(draft().kicker).toBe('Savings');
  });

  it('turns an ordinary savings account into an investment by picking the type', async () => {
    const tree = await render(account({ type: 'savings' }));
    await press(tree, 'Investment');
    await act(async () => saveButton(tree).props.onPress());
    expect(mockUpdate).toHaveBeenCalledWith(
      'acc-1',
      expect.objectContaining({ type: 'savings', tracked: true })
    );
  });

  it('asks before an investment goes back to Savings, and does nothing if cancelled', async () => {
    const { showAlert } = jest.requireMock('@/components/AppDialog');
    showAlert.mockImplementation(
      (_t: string, _m: string, buttons: { text: string; onPress?: () => void }[]) =>
        buttons.find((b) => b.text === 'Cancel')!.onPress!()
    );
    const tree = await render(tracked());
    await press(tree, 'Savings');
    await act(async () => saveButton(tree).props.onPress());
    expect(showAlert).toHaveBeenCalledWith('Stop tracking its value?', expect.any(String), expect.any(Array));
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('stops tracking and clears the investment fields once confirmed', async () => {
    const { showAlert } = jest.requireMock('@/components/AppDialog');
    showAlert.mockImplementation(
      (_t: string, _m: string, buttons: { text: string; onPress?: () => void }[]) =>
        buttons.find((b) => b.text === 'Stop tracking')!.onPress!()
    );
    const tree = await render(tracked());
    await press(tree, 'Savings');
    await act(async () => saveButton(tree).props.onPress());
    expect(mockUpdate).toHaveBeenCalledWith(
      'acc-1',
      expect.objectContaining({ tracked: false, investmentKind: null, fundingAccountId: null })
    );
  });
});

it('preserves stored paise when renaming an account', async () => {
  mockCount.mockResolvedValue(0);
  mockUpdate.mockReset().mockResolvedValue({});
  const tree = await render(account({ openingBalanceMinor: 12345 }));
  act(() =>
    tree.root
      .find((n) => typeof n.type === 'function' && n.props.label === 'Name')
      .props.onChangeText('Renamed')
  );
  await act(async () =>
    tree.root.find((n) => typeof n.type === 'function' && n.props.title === 'Save changes').props.onPress()
  );
  expect(mockUpdate).toHaveBeenCalledWith(
    'acc-1',
    expect.objectContaining({ name: 'Renamed', openingBalanceMinor: 12345 })
  );
  act(() => tree.unmount());
});

it('writes what a card owes with the true minus sign, as its tile does', async () => {
  mockCount.mockResolvedValue(0);
  const tree = await render(account({ type: 'credit_card', currentBalanceMinor: -500_000 }));
  expect(tree.root.findByProps({ testID: 'draft' }).props.figure).toBe('−₹5,000');
});

describe('Set actual balance', () => {
  beforeEach(() => {
    mockCount.mockResolvedValue(0);
    mockShowUndo.mockReset();
    (showAlert as jest.Mock).mockReset();
  });
  const link = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => typeof n.type === 'function' && n.props.label === 'Set actual balance')[0];
  const open = async (tree: ReactTestRenderer) => {
    await act(async () => link(tree).props.onPress());
    return tree.root.findAllByType(SetBalanceSheet)[0];
  };

  it('is offered for an open everyday account, not an archived one, an investment or a hidden balance', async () => {
    expect(link(await render())).toBeTruthy();
    expect(link(await render(account({ archived: true })))).toBeUndefined();
    expect(
      link(await render(account({ type: 'savings', investment: {} as Account['investment'] })))
    ).toBeUndefined();
    mockHide = true;
    try {
      expect(link(await render(account({ type: 'savings' })))).toBeUndefined();
    } finally {
      mockHide = false;
    }
  });

  it('says beside the balance how much was corrected', async () => {
    const tree = await render(account({ correctedMinor: 5_000 }));
    expect(tree.root.findByProps({ testID: 'draft' }).props.meta).toBe(
      'Opened with ₹12,500 · Corrected by +₹50'
    );
  });

  it('takes a saved correction off with Undo, and puts a removed one back', async () => {
    const tree = await render();
    const sheet = await open(tree);
    act(() => sheet.props.onSaved({ id: 'c1' }));
    expect(tree.root.findAllByType(SetBalanceSheet)).toHaveLength(0);
    expect(mockShowUndo).toHaveBeenLastCalledWith('Set the balance of “Rainy day”', expect.any(Function));
    await act(async () => mockShowUndo.mock.lastCall![1]());
    expect(mockRemoveCorrection).toHaveBeenCalledWith('c1');
    const row = { table: 'balance_corrections', row: { id: 'c0' } };
    const again = await open(tree);
    act(() => again.props.onRemoved(row));
    expect(mockShowUndo).toHaveBeenLastCalledWith('Correction removed', expect.any(Function));
    await act(async () => mockShowUndo.mock.lastCall![1]());
    expect(mockRestoreCorrection).toHaveBeenCalledWith(row);
  });

  it('asks for typed changes to be saved first', async () => {
    const tree = await render();
    act(() =>
      tree.root
        .find((n) => typeof n.type === 'function' && n.props.label === 'Name')
        .props.onChangeText('New')
    );
    expect(await open(tree)).toBeUndefined();
    expect(showAlert).toHaveBeenCalledWith('Save your changes first', expect.any(String));
  });
});

it('offers Archive, not a Delete that would be refused, for an unused account with a corrected balance', async () => {
  mockCount.mockResolvedValue(0);
  expect(texts(await render())).toContain('link:Delete account');
  mockHasRecords.mockResolvedValueOnce(true);
  const shown = texts(await render());
  expect(shown).toContain('link:Archive account');
  expect(shown).not.toContain('link:Delete account');
});
