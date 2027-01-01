/**
 * Entry detail sheet: "Log again today" saves it for today with undo; "Schedule it" opens a prefilled
 * rule form (monthly, from its next same day); the category row opens its page. Loan-tied entries get none.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

let mockHideAmounts = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHideAmounts }) }));

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({
    visible,
    children,
    footer,
  }: {
    visible: boolean;
    children: React.ReactNode;
    footer?: React.ReactNode;
  }) =>
    visible ? (
      <>
        {children}
        {footer}
      </>
    ) : null,
  SheetFooter: ({ children }: { children: React.ReactNode }) => children,
}));
// The stack: Activity only, unless a test puts a category page on it.
const mockStack = { routes: [{ name: '(tabs)' }] as { name: string; params?: object }[] };
// Presses follow each other faster than a real double tap would be told apart.
jest.mock('@/lib/pushOnce', () => ({
  pushOnce: (href: unknown) => require('expo-router').router.push(href),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  useNavigation: () => ({
    getState: () => ({ routes: mockStack.routes, index: mockStack.routes.length - 1 }),
  }),
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
const mockRule = {
  current: null as null | {
    visible: boolean;
    onClose: () => void;
    editing?: object | null;
    onSaved: (saved?: { nextRunDate: string }) => void;
    prefill?: { nextRunDate: string; amountMinor: number };
  },
};
jest.mock('@/features/recurring/RuleModal', () => ({
  RuleModal: (props: typeof mockRule.current) => {
    mockRule.current = props;
    return null;
  },
}));
const mockLink = { current: null as null | { kind: string; loanPaymentId?: string }, fail: false };
const mockFrom = { current: null as null | { name: string; rule: object } };
const mockSame = { current: null as null | { name: string; rule: object } };
jest.mock('@/db/entryRule', () => ({
  getEntryRule: jest.fn(async () => mockFrom.current),
  findSameSchedule: jest.fn(async () => mockSame.current),
}));
jest.mock('@/db/dueRule', () => ({ findDueRule: async () => null, unsettleOccurrence: jest.fn() }));
jest.mock('@/db/ledger', () => ({
  createTransaction: jest.fn(async () => ({ id: 'again' })),
  listAccounts: jest.fn(async () => [{ id: 'fund', investment: {} }]),
  deleteTransaction: jest.fn(),
  restoreTransaction: jest.fn(),
  getTransactionLink: jest.fn(async () => {
    if (mockLink.fail) throw new Error('db locked');
    return mockLink.current;
  }),
}));
jest.mock('@/db/loans', () => ({ undoInstallmentPayment: jest.fn() }));
jest.mock('@/db/people', () => ({ undoPersonTransaction: jest.fn(), restoreLedgerEntry: jest.fn() }));

import { TransactionDetailModal } from './TransactionDetailModal';
import { createTransaction, deleteTransaction } from '@/db/ledger';
import { router } from 'expo-router';
import { toLocalIsoDate } from '@/lib/date';

const lunch = {
  id: 't1',
  type: 'expense' as const,
  accountId: 'bank',
  toAccountId: null,
  categoryId: 'food',
  amountMinor: 11000,
  date: '2026-01-15',
  note: 'Lunch',
  paymentMode: null,
  loanPaymentId: null,
  splitId: null,
  isRefund: false,
  loanId: null,
  createdAt: '',
};

const mounted: ReactTestRenderer[] = [];
afterEach(() => {
  act(() => {
    for (const tree of mounted) tree.unmount();
  });
  mounted.length = 0;
});
async function render(
  entry: object = lunch,
  categories = [{ id: 'food', name: 'Food', icon: 'food', color: '#FF9E7D' } as any]
) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <TransactionDetailModal
        tx={entry as any}
        accounts={[{ id: 'bank', name: 'Bank' } as any]}
        categories={categories}
        onClose={jest.fn()}
        onEdit={jest.fn()}
        onChanged={jest.fn()}
      />
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  mounted.push(tree);
  return tree;
}
/** The pressable rows and buttons labelled `label` — actions and links in the sheet. */
const rows = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll(
    (n) =>
      (n.props.label === label || n.props.accessibilityLabel === label) &&
      typeof n.props.onPress === 'function'
  );

beforeEach(() => {
  mockHideAmounts = false;
  mockLink.current = null;
  mockLink.fail = false;
  (createTransaction as jest.Mock).mockClear();
});

beforeAll(async () => {
  await render();
}, 180000);

describe('entry detail', () => {
  it('opens from nothing: the same hooks run before and after there is an entry', async () => {
    const props = {
      accounts: [{ id: 'bank', name: 'Bank' }] as any,
      categories: [{ id: 'food', name: 'Food', icon: 'food', color: '#FF9E7D' }] as any,
      onClose: jest.fn(),
      onEdit: jest.fn(),
      onChanged: jest.fn(),
    };
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<TransactionDetailModal tx={null} {...props} />);
    });
    mounted.push(tree);
    await act(async () => {
      tree.update(<TransactionDetailModal tx={lunch as any} {...props} />);
    });
    expect(rows(tree, 'Log again today').length).toBeGreaterThan(0);
  });

  it.each([
    [1, 96],
    [2, '100%'],
  ])('lays Log today, Recurring and Refund out at text scale %s with a basis of %s', async (scale, basis) => {
    const spy = jest.spyOn(require('@/hooks/useFontScale'), 'useFontScale').mockReturnValue(scale);
    const tree = await render();
    const style = rows(tree, 'Log again today')[0].props.style;
    const flat = StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style);
    expect(flat.flexBasis).toBe(basis);
    spy.mockRestore();
  });

  it('logs the same entry again for today, with an undo', async () => {
    const tree = await render();
    await act(async () => {
      await rows(tree, 'Log again today')[0].props.onPress();
    });
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: 'food',
        amountMinor: 11000,
        note: 'Lunch',
        date: toLocalIsoDate(new Date()),
      })
    );
    expect(mockShowUndo).toHaveBeenCalledWith('Logged again for today', expect.any(Function));
  });

  it('preserves the recorded payment method when logging again', async () => {
    const tree = await render({ ...lunch, paymentMode: 'upi' });
    await act(async () => {
      await rows(tree, 'Log again today')[0].props.onPress();
    });
    expect(createTransaction).toHaveBeenCalledWith(expect.objectContaining({ paymentMode: 'upi' }));
  });

  it('keeps the refund flag when a refund is logged again', async () => {
    const tree = await render({ ...lunch, type: 'income', isRefund: true });
    await act(async () => {
      await rows(tree, 'Log again today')[0].props.onPress();
    });
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'income', isRefund: true })
    );
  });

  it('does not turn an ordinary entry into a refund', async () => {
    const tree = await render();
    await act(async () => {
      await rows(tree, 'Log again today')[0].props.onPress();
    });
    expect(createTransaction).toHaveBeenCalledWith(expect.objectContaining({ isRefund: false }));
  });

  it('leaves the checking state and keeps Edit usable when the link lookup fails', async () => {
    mockLink.fail = true;
    const tree = await render();
    const text = JSON.stringify(tree.toJSON());
    expect(text).not.toContain('Checking…');
    expect(text).toContain('Couldn’t check whether this entry is tied to a loan or a person');
    expect(
      tree.root.findAll((n) => n.props.title === 'Edit' && typeof n.props.onPress === 'function').length
    ).toBeGreaterThan(0);
  });

  it('opens the rule form filled in, monthly from its next same day still ahead', async () => {
    const tree = await render();
    await act(async () => {
      rows(tree, 'Schedule it')[0].props.onPress();
    });
    expect(mockRule.current?.visible).toBe(true);
    expect(rows(tree, 'Log again today')).toHaveLength(0);
    expect(tree.root.findByType(require('@/components/ModalSheet').ModalSheet).props.visible).toBe(false);
    const next = mockRule.current!.prefill!.nextRunDate;
    expect(next > toLocalIsoDate(new Date())).toBe(true);
    expect(next.slice(8)).toBe('15');
    expect(mockRule.current?.prefill?.amountMinor).toBe(11000);
    await act(async () => mockRule.current?.onClose());
    expect(mockRule.current?.visible).toBe(false);
    expect(rows(tree, 'Log again today').length).toBeGreaterThan(0);
  });

  it('just closes when opened from that category’s own page', async () => {
    mockStack.routes = [{ name: '(tabs)' }, { name: 'category/[id]', params: { id: 'food' } }];
    try {
      const tree = await render();
      const link = rows(tree, 'Open Food category')[0];
      (router.push as jest.Mock).mockClear();
      act(() => link.props.onPress());
      expect(tree.root.findByType(TransactionDetailModal).props.onClose).toHaveBeenCalledTimes(1);
      expect(router.push).not.toHaveBeenCalled();
      expect(router.back).not.toHaveBeenCalled();
    } finally {
      mockStack.routes = [{ name: '(tabs)' }];
    }
  });

  it('opens the entry’s category page', async () => {
    const tree = await render();
    const link = rows(tree, 'Open Food category')[0];
    act(() => link.props.onPress());
    expect(router.push).toHaveBeenCalledWith('/category/food');
  });

  it('offers none of this for an entry tied to a loan', async () => {
    mockLink.current = { kind: 'loan', loanPaymentId: 'p1' };
    const tree = await render();
    expect(rows(tree, 'Refund options')).toHaveLength(0);
    expect(rows(tree, 'Log again today')).toHaveLength(0);
    expect(rows(tree, 'Schedule it')).toHaveLength(0);
  });
});

const shownText = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

describe('the entry card', () => {
  it('shows the category once, at the top, and no separate Category or Paid-from rows', async () => {
    const tree = await render();
    const text = shownText(tree);
    expect(text.filter((t) => t === 'Food')).toHaveLength(1);
    expect(text).not.toContain('Category');
    expect(text).not.toContain('Paid from');
  });

  it('puts the account beside the date on the card', async () => {
    const tree = await render();
    expect(shownText(tree).some((t) => t.includes('Bank') && t.includes('15'))).toBe(true);
  });

  it('names the year of an entry from an earlier year, and leaves it off this year’s', async () => {
    const year = new Date().getFullYear();
    const old = await render({ ...lunch, date: `${year - 2}-03-04` });
    expect(shownText(old).some((t) => t.includes('Bank') && t.includes(String(year - 2)))).toBe(true);
    const recent = await render({ ...lunch, date: `${year}-01-15` });
    expect(shownText(recent).some((t) => t.includes('Bank') && t.includes(String(year)))).toBe(false);
  });

  it('keeps the label as its own row only when the entry has one', async () => {
    const withLabel = await render();
    expect(shownText(withLabel)).toContain('Label');
    expect(shownText(withLabel)).toContain('Lunch');
    const without = await render({ ...lunch, note: '' });
    expect(shownText(without)).not.toContain('Label');
  });

  it('makes the category name the link to its page, but not on a transfer', async () => {
    const tree = await render();
    expect(rows(tree, 'Open Food category')).toHaveLength(1);
    const transfer = await render({ ...lunch, type: 'transfer', toAccountId: 'bank', categoryId: null });
    expect(
      transfer.root.findAll(
        (n) =>
          typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Open ')
      )
    ).toHaveLength(0);
  });

  it('describes each action for screen readers without showing a hint line', async () => {
    const tree = await render();
    expect(rows(tree, 'Log again today')[0].props.accessibilityHint).toBe('Same amount, account and label');
    const text = shownText(tree);
    for (const label of ['Log again today', 'Schedule it', 'Refund options']) {
      const hint = rows(tree, label)[0].props.accessibilityHint;
      expect(hint).toEqual(expect.any(String));
      expect(text).not.toContain(hint);
    }
  });
});

describe('deleting from the sheet', () => {
  it('asks once in place before it deletes', async () => {
    jest.mocked(deleteTransaction).mockClear();
    const tree = await render();
    act(() => rows(tree, 'Delete entry')[0].props.onPress());
    expect(deleteTransaction).not.toHaveBeenCalled();
    await act(async () => rows(tree, 'Delete, tap again to confirm')[0].props.onPress());
    expect(deleteTransaction).toHaveBeenCalledWith('t1');
  });

  it('offers the actions on the sheet itself as it opens', async () => {
    const tree = await render();
    expect(rows(tree, 'Log again today').length).toBeGreaterThan(0);
    expect(rows(tree, 'Refund options').length).toBeGreaterThan(0);
  });
});

it('keeps a sensitive parent category masked when opening a child entry detail', async () => {
  mockHideAmounts = true;
  const tree = await render(lunch, [
    { id: 'parent', name: 'Investments', icon: 'tag', color: '#999999', isSensitive: true },
    { id: 'food', name: 'Child', icon: 'tag', color: '#999999', parentId: 'parent', isSensitive: false },
  ]);
  const shown = tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(Infinity).join(''))
    .join(' ');
  expect(shown).toContain('••••');
  expect(shown).not.toContain('₹110');
});

it('offers one refund action with separate received and expected choices', async () => {
  const dialog = require('@/components/AppDialog');
  const alert = jest.spyOn(dialog, 'showAlert').mockImplementation(() => {});
  try {
    (router.push as jest.Mock).mockClear();
    const tree = await render();
    const named = tree.root.findAll(
      (n) => /refund/i.test(n.props.accessibilityLabel ?? '') && typeof n.props.onPress === 'function'
    );
    expect([...new Set(named.map((n) => n.props.accessibilityLabel))]).toEqual(['Refund options']);
    act(() => rows(tree, 'Refund options')[0].props.onPress());
    const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Expecting later', 'Received now']);
    act(() => buttons.find((b) => b.text === 'Received now')!.onPress!());
    // Recorded on the purchase itself, never as a loose entry that could be saved a second time.
    expect(router.push).not.toHaveBeenCalled();
    const tracker = tree.root.findByType(require('./RefundTracker').RefundTracker);
    expect(tracker.props.request).toEqual(expect.objectContaining({ mode: 'receive' }));
  } finally {
    alert.mockRestore();
  }
});

it('routes an expected refund to its receipt tracker instead of an unlinked refund entry', async () => {
  const alert = jest.spyOn(require('@/components/AppDialog'), 'showAlert').mockImplementation(() => {});
  try {
    mockLink.current = { kind: 'refund-expected' };
    (router.push as jest.Mock).mockClear();
    const tree = await render();
    act(() => rows(tree, 'Refund options')[0].props.onPress());
    const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
    act(() => buttons.find((b) => b.text === 'Received now')!.onPress!());
    expect(router.push).not.toHaveBeenCalled();
    const tracker = tree.root.findByType(require('./RefundTracker').RefundTracker);
    expect(tracker.props.request).toEqual(expect.objectContaining({ mode: 'receive' }));
  } finally {
    alert.mockRestore();
  }
});

it('says the ledger changed once an entry is scheduled, so Home’s Upcoming shows it without leaving', async () => {
  const changed = jest.fn();
  const stop = require('@/lib/dataEvents').onTransactionsChanged(changed);
  try {
    const tree = await render();
    act(() => rows(tree, 'Schedule it')[0].props.onPress());
    expect(changed).not.toHaveBeenCalled();
    act(() => mockRule.current!.onSaved());
    expect(changed).toHaveBeenCalledTimes(1);
    expect(mockRule.current!.visible).toBe(false);
    // The sheet says it happened, and doesn't offer to schedule the same entry twice.
    expect(tree.root.findAll((n) => n.props.children === 'Scheduled.').length).toBeGreaterThan(0);
    expect(rows(tree, 'Schedule it')).toHaveLength(0);
  } finally {
    stop();
  }
});

it('does not offer recurring income for a refund with an expense category', async () => {
  const tree = await render({ ...lunch, type: 'income', isRefund: true });
  expect(rows(tree, 'Schedule it')).toHaveLength(0);
  expect(rows(tree, 'Log again today').length).toBeGreaterThan(0);
});

describe('an entry that moves money into or out of an investment', () => {
  const accounts = [
    { id: 'bank', name: 'Bank' },
    { id: 'fund', name: 'Nifty 50', investment: {} },
  ] as any[];
  const transfer = (over: object) => ({
    ...lunch,
    type: 'transfer' as const,
    categoryId: null,
    note: '',
    ...over,
  });
  async function heroOf(entry: object) {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <TransactionDetailModal
          tx={entry as any}
          accounts={accounts}
          categories={[]}
          onClose={jest.fn()}
          onEdit={jest.fn()}
          onChanged={jest.fn()}
        />
      );
    });
    mounted.push(tree);
    return tree.root.find((n) => typeof n.props.kicker === 'string').props;
  }
  const kickerOf = async (tx: Parameters<typeof heroOf>[0]) => (await heroOf(tx)).kicker;

  it('is called Invested, or SIP when a recurring rule posted it', async () => {
    expect(await kickerOf(transfer({ accountId: 'bank', toAccountId: 'fund' }))).toBe('Invested');
    expect(await kickerOf(transfer({ accountId: 'bank', toAccountId: 'fund', ruleId: 'r1' }))).toBe('SIP');
  });
  it('is called Withdrawn when it leaves the investment', async () => {
    expect(await kickerOf(transfer({ accountId: 'fund', toAccountId: 'bank' }))).toBe('Withdrawn');
  });
  it('has the same icon as its row in the list', async () => {
    expect((await heroOf(transfer({ accountId: 'bank', toAccountId: 'fund' }))).icon).toBe('trending-up');
    expect((await heroOf(transfer({ accountId: 'fund', toAccountId: 'bank' }))).icon).toBe('trending-down');
  });
  it('names both accounts in the direction the money went, in place of a category', async () => {
    const invested = await heroOf(transfer({ accountId: 'bank', toAccountId: 'fund' }));
    expect(invested.title).toBe('Bank → Nifty 50');
    expect(invested.onPressTitle).toBeUndefined();
    expect((await heroOf(transfer({ accountId: 'fund', toAccountId: 'bank' }))).title).toBe(
      'Nifty 50 → Bank'
    );
  });
  it('stays a Transfer between ordinary accounts', async () => {
    expect(await kickerOf(transfer({ accountId: 'bank', toAccountId: 'cash' }))).toBe('Transfer');
  });
});

describe('an entry a schedule recorded', () => {
  const rent = { ...lunch, note: 'Rent', ruleId: 'r1' };
  afterEach(() => {
    mockFrom.current = null;
  });

  it('names its schedule, opens it, and does not offer a second one', async () => {
    mockFrom.current = { name: 'Rent', rule: { id: 'r1' } };
    const tree = await render(rent);
    expect(rows(tree, 'Schedule it')).toHaveLength(0);
    expect(rows(tree, 'Log again today').length).toBeGreaterThan(0);
    act(() => rows(tree, 'From Scheduled')[0].props.onPress());
    expect(mockRule.current).toMatchObject({ visible: true, editing: { id: 'r1' } });
  });

  it('can be scheduled again once that schedule is deleted', async () => {
    const tree = await render(rent);
    expect(rows(tree, 'From Scheduled')).toHaveLength(0);
    expect(rows(tree, 'Schedule it').length).toBeGreaterThan(0);
  });

  it('says so before making a second schedule just like a running one, and can open that one', async () => {
    const dialog = jest.spyOn(require('@/components/AppDialog'), 'showAlert').mockImplementation(() => {});
    mockSame.current = { name: 'Lunch', rule: { id: 'r9', nextRunDate: '2030-02-15' } };
    try {
      const tree = await render();
      act(() => rows(tree, 'Schedule it')[0].props.onPress());
      expect(mockRule.current?.visible).toBe(false);
      const [title, message, buttons] = dialog.mock.calls[0] as [
        string,
        string,
        { text: string; onPress: () => void }[],
      ];
      expect(title).toBe('Already scheduled');
      expect(message).toContain('2030');
      expect(message).not.toContain('110');
      const press = (text: string) => act(() => buttons.find((b) => b.text === text)!.onPress());
      press('Open it');
      expect(mockRule.current).toMatchObject({ visible: true, editing: { id: 'r9' } });
      await act(async () => mockRule.current!.onClose());
      press('Add another');
      expect(mockRule.current).toMatchObject({ visible: true, editing: null });
      // It was not recorded by that schedule, so it is not said to come from it.
      expect(rows(tree, 'From Scheduled')).toHaveLength(0);
    } finally {
      mockSame.current = null;
      dialog.mockRestore();
    }
  });
});

it('asks before undoing a Friends & family entry, then offers to put both sides back', async () => {
  const people = jest.requireMock('@/db/people');
  const alert = jest.mocked(jest.requireMock('@/components/AppDialog').showAlert as jest.Mock);
  const removed = [{ table: 'transactions', row: { id: 't1' } }];
  people.undoPersonTransaction.mockResolvedValueOnce(removed);
  mockShowUndo.mockClear();
  mockLink.current = { kind: 'person' };
  try {
    const tree = await render();
    const undo = tree.root.find(
      (n) => n.props.title === 'Undo entry' && typeof n.props.onPress === 'function'
    );
    act(() => undo.props.onPress());
    expect(alert.mock.calls.at(-1)![0]).toBe('Undo this entry?');
    expect(people.undoPersonTransaction).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls.at(-1)![2][1].onPress());
    expect(people.undoPersonTransaction).toHaveBeenCalledWith('t1');
    expect(mockShowUndo).toHaveBeenCalledWith('Removed the Friends & family entry', expect.any(Function));
    await act(async () => mockShowUndo.mock.calls.at(-1)![1]());
    expect(people.restoreLedgerEntry).toHaveBeenCalledWith(removed);
    // A failed undo offers no way back from something that never happened.
    mockShowUndo.mockClear();
    people.undoPersonTransaction.mockRejectedValueOnce(new Error('disk full'));
    act(() => undo.props.onPress());
    await act(async () => alert.mock.calls.at(-1)![2][1].onPress());
    expect(alert).toHaveBeenLastCalledWith('Couldn’t undo', 'disk full');
    expect(mockShowUndo).not.toHaveBeenCalled();
  } finally {
    mockLink.current = null;
  }
});

it('keeps the note when a withdrawal logged again goes through Add', async () => {
  (router.push as jest.Mock).mockClear();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <TransactionDetailModal
        tx={
          {
            ...lunch,
            type: 'transfer',
            accountId: 'fund',
            toAccountId: 'bank',
            categoryId: null,
            note: 'Fees & books',
          } as any
        }
        accounts={
          [
            { id: 'bank', name: 'Bank' },
            { id: 'fund', name: 'Fund', investment: {} },
          ] as any[]
        }
        categories={[]}
        onClose={jest.fn()}
        onEdit={jest.fn()}
        onChanged={jest.fn()}
      />
    );
  });
  mounted.push(tree);
  await act(async () => {
    await rows(tree, 'Log again today')[0].props.onPress();
  });
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/add-transaction',
    params: {
      type: 'transfer',
      accountId: 'fund',
      toAccountId: 'bank',
      amount: '11000',
      note: 'Fees & books',
    },
  });
});
