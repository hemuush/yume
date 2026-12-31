jest.mock('@/db/entryDraft', () => ({
  readEntryDraft: jest.fn(async () => null),
  writeEntryDraft: jest.fn(async () => {}),
  writeEntryDraftOn: jest.fn(async () => {}),
}));
/**
 * The Add screen's save paths with the data layer mocked: save/edit, validation errors, staged batches,
 * friend entries, number-pad sums, repeat-check warning, account-follows-category, "Your usual" and search.
 */
import { create, act, ReactTestRenderer, ReactTestInstance } from 'react-test-renderer';
import { Keyboard, Text, TextInput } from 'react-native';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView: require('react-native').View,
  KeyboardProvider: ({ children }: { children: unknown }) => children,
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
  KeyboardAwareScrollView: require('react-native').View,
  KeyboardStickyView: require('react-native').View,
}));
// Keeps the header's right-hand button so a test can press it (the trash on an edit); what sits in the
// band (the type switch) still renders.
const mockHeaderRight: { current: React.ReactElement<{ onPress: () => void }> | null } = { current: null };
jest.mock('@/components/SkyHeader', () => ({
  SkyHeader: ({
    actions,
    children,
  }: {
    actions?: React.ReactElement<{ onPress: () => void }>;
    children?: React.ReactNode;
  }) => {
    mockHeaderRight.current = actions ?? null;
    return children ?? null;
  },
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/features/profile/AddAccountModal', () => ({ AddAccountModal: () => null }));
jest.mock('@/components/CalendarSheet', () => ({ CalendarSheet: () => null }));
jest.mock('@/features/home/RepeatEntrySheet', () => ({ RepeatEntrySheet: () => null }));
// Sheets render their contents in place while open.
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));
const mockAddPersonVisible = { current: false };
jest.mock('@/features/people/AddPersonModal', () => ({
  AddPersonModal: ({ visible }: { visible: boolean }) => {
    mockAddPersonVisible.current = visible;
    return null;
  },
}));

const mockDispatch = jest.fn();
// The leave guard: its latest "prevent?" flag and the callback that runs when a back is blocked.
const mockGuard: { prevent: boolean; onBlocked: (o: { data: { action: unknown } }) => void } = {
  prevent: false,
  onBlocked: () => {},
};
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (prevent: boolean, onBlocked: typeof mockGuard.onBlocked) => {
    mockGuard.prevent = prevent;
    mockGuard.onBlocked = onBlocked;
  },
}));

const mockParams: { current: Record<string, string | undefined> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useNavigation: () => ({ dispatch: mockDispatch }),
  useLocalSearchParams: () => mockParams.current,
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

const account = (id: string, name: string, type = 'bank') => ({
  id,
  name,
  type,
  currency: 'INR',
  openingBalanceMinor: 0,
  archived: false,
});
const category = (id: string, name: string, kind: 'expense' | 'income') => ({
  id,
  name,
  kind,
  icon: 'tag',
  color: '#8FCBFF',
  parentId: null,
  archived: false,
});
const mockDue = { current: null as null | object };
jest.mock('@/db/dueRule', () => ({
  findDueRule: async () => mockDue.current,
  unsettleOccurrence: jest.fn(),
}));
jest.mock('@/db/ledger', () => ({
  listAccounts: jest.fn(async () => [account('bank', 'Bank'), account('cash', 'Cash', 'cash')]),
  listCategories: jest.fn(async () => [
    category('food', 'Food', 'expense'),
    category('travel', 'Travel', 'expense'),
    { ...category('rapido', 'Rapido', 'expense'), parentId: 'travel' },
    category('salary', 'Salary', 'income'),
  ]),
  createTransaction: jest.fn(async () => ({})),
  updateTransaction: jest.fn(async () => ({})),
  undoTransactionEdit: jest.fn(async () => {}),
  deleteTransaction: jest.fn(),
  restoreTransaction: jest.fn(),
  getTransactionById: jest.fn(async () => null),
  getTransactionLink: jest.fn(async () => null),
  getLastAccountForCategory: jest.fn(async () => null),
  findRecentRepeat: jest.fn(async () => null),
}));
jest.mock('@/db/settings', () => ({
  ...jest.requireActual('@/db/settings'),
  getAddDefaults: jest.fn(async () => ({})),
  setAddDefaults: jest.fn(async () => {}),
}));
jest.mock('@/db/splits', () => ({
  saveSplit: jest.fn(async () => 'split-1'),
  getSplitParts: jest.fn(async () => []),
  deleteSplit: jest.fn(),
  restoreSplit: jest.fn(),
  undoSplitEdit: jest.fn(),
}));
jest.mock('@/db/people', () => ({
  listPeople: jest.fn(async () => [{ id: 'p1', name: 'Aarav', balanceMinor: 0, lastActivityDate: null }]),
  recordMoneyGivenToPerson: jest.fn(async () => {}),
  recordMoneyReceivedFromPerson: jest.fn(async () => {}),
  addLedgerEntry: jest.fn(async () => {}),
}));

import AddTransactionScreen from '../../../app/add-transaction';
import { router } from 'expo-router';
import {
  listAccounts,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  restoreTransaction,
  getTransactionById,
  getLastAccountForCategory,
  findRecentRepeat,
} from '@/db/ledger';
import { getAddDefaults, setAddDefaults } from '@/db/settings';
import { saveSplit, deleteSplit, restoreSplit, getSplitParts } from '@/db/splits';
import { AddBudgetCard } from './components/AddBudgetCard';
import { TransferAccounts } from './components/TransferAccounts';
import { openSplitSession, finishSplitSession, getSplitSession } from './splitSession';
import { addLedgerEntry, listPeople } from '@/db/people';
import { showAlert } from '@/components/AppDialog';

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<AddTransactionScreen />);
  });
  await act(settle);
  return tree;
}

const textOf = (n: ReactTestInstance) => [].concat(n.props.children).join('');
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map(textOf);

/** The innermost pressable whose visible text is exactly `label`. */
function pressable(tree: ReactTestRenderer, label: string): ReactTestInstance {
  const matches = tree.root.findAll(
    (n) => typeof n.props.onPress === 'function' && n.findAllByType(Text).some((t) => textOf(t) === label)
  );
  if (matches.length === 0) throw new Error(`No pressable labelled "${label}"`);
  return matches.reduce((a, b) => (b.findAllByType(Text).length < a.findAllByType(Text).length ? b : a));
}
async function press(tree: ReactTestRenderer, label: string) {
  await act(async () => {
    await pressable(tree, label).props.onPress();
    await settle();
  });
}
/** Presses an icon-only button by its accessibility label (the pad's Hide button has no text). */
async function pressLabelled(tree: ReactTestRenderer, label: string) {
  await act(async () => {
    await tree.root
      .find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
      .props.onPress();
    await settle();
  });
}
const KEY_LABEL: Record<string, string> = {
  '.': 'decimal point',
  '+': 'plus',
  '−': 'minus',
  '×': 'times',
  '÷': 'divide',
};
/** Taps each character on the number pad. */
async function typeAmount(tree: ReactTestRenderer, value: string) {
  for (const ch of value) {
    const label = KEY_LABEL[ch] ?? ch;
    await act(async () => {
      tree.root
        .find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
        .props.onPress();
    });
  }
}
/** Opens the pad from the amount (as an edit needs), and clears it with a long-press on ⌫. */
async function clearAmount(tree: ReactTestRenderer) {
  await act(async () => {
    tree.root
      .find(
        (n) =>
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.startsWith('Amount,') &&
          n.props.onPress
      )
      .props.onPress();
  });
  await act(async () => {
    tree.root
      .find((n) => n.props.accessibilityLabel === 'delete' && typeof n.props.onLongPress === 'function')
      .props.onLongPress();
  });
}
/** The Save button's title: plain "Save", or "Save ₹250 · Food" once there is something to name. */
const isSaveTitle = (t?: string) => t === 'Save' || !!t?.startsWith('Save ₹');
/** Save, then wait past the short "done" tick before going back. */
async function save(tree: ReactTestRenderer, title = 'Save') {
  await act(async () => {
    await tree.root
      .find(
        (n) =>
          (title === 'Save' ? isSaveTitle(n.props.title) : n.props.title === title) &&
          typeof n.props.onPress === 'function'
      )
      .props.onPress();
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
}

// Loads React Native's lazily-required components once, with a generous budget.
beforeAll(async () => {
  await render();
}, 180000);

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.current = {};
});

describe('Add screen', () => {
  it('waits for account data before showing entry fields or an empty-account prompt', async () => {
    const listAccounts: jest.Mock = jest.requireMock('@/db/ledger').listAccounts;
    let resolveAccounts!: (accounts: ReturnType<typeof account>[]) => void;
    listAccounts.mockReturnValueOnce(new Promise((resolve) => (resolveAccounts = resolve)));
    const tree = await render();
    try {
      expect(texts(tree)).not.toContain('Loading entry…');
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 220));
      });
      expect(texts(tree)).toContain('Loading entry…');
      expect(texts(tree)).not.toContain('Add your first account');
      expect(texts(tree)).not.toContain('Food');

      await act(async () => {
        resolveAccounts([account('bank', 'Bank')]);
        await settle();
      });
      expect(texts(tree)).toContain('Bank');
      expect(texts(tree)).toContain('Food');
      expect(texts(tree)).not.toContain('Loading entry…');
      expect(texts(tree)).not.toContain('Add your first account');
    } finally {
      act(() => tree.unmount());
    }
  });

  it.each([true, false])(
    'keeps batch save available at enlarged text with the pad open: %s',
    async (padOpen) => {
      const fontScale = jest.spyOn(require('@/hooks/useFontScale'), 'useFontScale').mockReturnValue(2);
      const tree = await render();
      try {
        await press(tree, 'Food');
        await typeAmount(tree, '120');
        if (!padOpen) await pressLabelled(tree, 'Hide pad');
        await press(tree, 'Add more');
        await save(tree, 'Save 1 entry');
        expect(createTransaction).toHaveBeenCalledTimes(1);
        expect(createTransaction).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 12000 }));
      } finally {
        act(() => tree.unmount());
        fontScale.mockRestore();
      }
    }
  );

  it('keeps Save disabled until the complete saved split has loaded and offers retry on failure', async () => {
    mockParams.current = { id: 't1', amount: '10000', categoryId: 'food' };
    const tx = {
      id: 't1',
      type: 'expense',
      amountMinor: 10000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
      splitId: 's1',
    };
    jest
      .mocked(getTransactionById)
      .mockResolvedValueOnce(tx as never)
      .mockResolvedValueOnce(tx as never);
    jest
      .mocked(getSplitParts)
      .mockRejectedValueOnce(new Error('split read failed'))
      .mockResolvedValueOnce([
        { id: 't1', categoryId: 'food', amountMinor: 10000 },
        { id: 't2', categoryId: 'travel', amountMinor: 10000 },
      ] as never);
    const tree = await render();
    const button = tree.root.find(
      (n) => n.props.title === 'Save changes' && typeof n.props.onPress === 'function'
    );
    expect(button.props.disabled).toBe(true);
    expect(mockHeaderRight.current).toBeNull();
    expect(texts(tree)).not.toContain('You spent');
    expect(texts(tree)).not.toContain('Show pad');
    expect(
      tree.root.findAll((n) => n.props.accessibilityRole === 'tab' && n.props.accessibilityState?.selected)
    ).toHaveLength(0);
    await act(async () => {
      button.props.onPress();
      await settle();
    });
    expect(createTransaction).not.toHaveBeenCalled();
    expect(updateTransaction).not.toHaveBeenCalled();
    await press(tree, 'Retry loading');
    expect(texts(tree)).toContain('Split 2 ways');
    expect(mockGuard.prevent).toBe(false);
    await save(tree, 'Save changes');
    expect(saveSplit).toHaveBeenCalledTimes(1);
    expect(updateTransaction).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('blocks Save while deletion is pending and never navigates after the edit closes', async () => {
    const changed = jest.spyOn(require('@/lib/dataEvents'), 'emitTransactionsChanged');
    mockParams.current = { id: 't1' };
    jest.mocked(getTransactionById).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
    } as never);
    let finish!: (value: never) => void;
    jest.mocked(deleteTransaction).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const tree = await render();
    const onSave = tree.root.find(
      (n) => n.props.title === 'Save changes' && typeof n.props.onPress === 'function'
    ).props.onPress;
    act(() => mockHeaderRight.current!.props.onPress());
    const remove = jest.mocked(showAlert).mock.calls[0][2]!.find((b) => b.text === 'Delete')!.onPress!;
    let deleting!: Promise<unknown>;
    await act(async () => {
      deleting = Promise.resolve(remove());
      await settle();
    });
    await act(async () => {
      onSave();
      await settle();
    });
    expect(updateTransaction).not.toHaveBeenCalled();
    act(() => tree.unmount());
    await act(async () => {
      finish({ table: 'transactions', row: { id: 't1' } } as never);
      await deleting;
    });
    expect(router.back).not.toHaveBeenCalled();
    expect(mockShowUndo).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(1);
    changed.mockRestore();
  });

  it('allows retry after a deletion fails', async () => {
    mockParams.current = { id: 't1' };
    jest.mocked(getTransactionById).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
    } as never);
    jest.mocked(deleteTransaction).mockRejectedValueOnce(new Error('database busy'));
    const tree = await render();
    act(() => mockHeaderRight.current!.props.onPress());
    await act(async () => {
      await jest.mocked(showAlert).mock.calls[0][2]!.find((b) => b.text === 'Delete')!.onPress!();
    });
    expect(texts(tree)).toContain('database busy');
    await save(tree, 'Save changes');
    expect(updateTransaction).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('ignores a queued save tap after the first save commits', async () => {
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '120');
    const onSave = tree.root.find((n) => isSaveTitle(n.props.title) && typeof n.props.onPress === 'function')
      .props.onPress;
    await act(async () => {
      onSave();
      await settle();
    });
    expect(createTransaction).toHaveBeenCalledTimes(1);
    await act(async () => {
      onSave();
      await settle();
    });
    expect(createTransaction).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('keeps the paise typed and saves the displayed value', async () => {
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '120.50');
    expect(texts(tree)).toContain('₹120.5');
    await save(tree);
    expect(createTransaction).toHaveBeenLastCalledWith(expect.objectContaining({ amountMinor: 12050 }));
  });
  it('does not let an account lookup override a later manual choice', async () => {
    let finish!: (id: string) => void;
    (getLastAccountForCategory as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        })
    );
    const tree = await render();
    await press(tree, 'Food');
    await act(async () => {
      tree.root
        .find((n) => n.props.accessibilityLabel?.startsWith('Account,') && n.props.onPress)
        .props.onPress();
    });
    await act(async () => {
      tree.root.find((n) => n.props.accessibilityLabel === 'Cash, cash' && n.props.onPress).props.onPress();
    });
    await act(async () => {
      finish('bank');
      await settle();
    });
    await typeAmount(tree, '120');
    await save(tree);
    expect(createTransaction).toHaveBeenLastCalledWith(expect.objectContaining({ accountId: 'cash' }));
  });

  it('queues only once when Add to list is tapped during repeat detection', async () => {
    let finish!: (result: null) => void;
    (findRecentRepeat as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<null>((resolve) => {
          finish = resolve;
        })
    );
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '120');
    const button = pressable(tree, 'Add more');
    await act(async () => {
      button.props.onPress();
      button.props.onPress();
    });
    await act(async () => {
      finish(null);
      await settle();
    });
    await save(tree, 'Save 1 entry');
    expect(createTransaction).toHaveBeenCalledTimes(1);
  });

  it('counts both the queued entry and populated current form', async () => {
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '120');
    await press(tree, 'Add more');
    await typeAmount(tree, '40');
    await save(tree, 'Save 2 entries');
    expect(createTransaction).toHaveBeenCalledTimes(2);
  });

  it('hides and reopens the number pad without losing the amount', async () => {
    const tree = await render();
    await typeAmount(tree, '120');
    const categoryScroll = tree.root.findAll((n) => typeof n.props.bottomOffset === 'number')[0];
    // The category row ends in an All tile that opens the whole picker (and its search) in a sheet.
    expect(
      categoryScroll.findAll((n) => n.props.accessibilityLabel === 'All categories').length
    ).toBeGreaterThan(0);
    expect(
      categoryScroll.findAll((n) => String(n.props.accessibilityLabel).startsWith('Amount,'))
    ).toHaveLength(0);
    await pressLabelled(tree, 'Hide pad');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'delete')).toHaveLength(0);
    await pressLabelled(tree, 'Show number pad');
    expect(texts(tree)).toContain('₹120');
  });

  it('keeps the pad open when a category is picked after an amount, and Save names the amount', async () => {
    const tree = await render();
    await typeAmount(tree, '250');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'delete').length).toBeGreaterThan(0);
    // The card says the amount as what happened.
    expect(texts(tree)).toContain('You spent');
    expect(texts(tree).some((t) => t.includes('Pick a category ·'))).toBe(false);
    await press(tree, 'Food');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'delete').length).toBeGreaterThan(0);
    expect(tree.root.find((n) => n.props.title === 'Save ₹250')).toBeTruthy();
    // The card says what Save will record.
    expect(texts(tree).some((t) => t.startsWith('on Food · from Bank'))).toBe(true);
  });

  it('keeps the pad up when a category is picked before any amount', async () => {
    const tree = await render();
    await press(tree, 'Food');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'delete').length).toBeGreaterThan(0);
  });

  it('explains invalid calculations and disables Save', async () => {
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '1÷0');
    expect(texts(tree)).toContain('Enter a positive amount. Check the calculation.');
    expect(tree.root.find((n) => isSaveTitle(n.props.title)).props.disabled).toBe(true);
    expect(texts(tree)).toContain('₹—');
  });
  it('opens with no category picked, even one saved before, but keeps the account', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'cash', categoryId: 'food' },
    });
    const tree = await render();
    await typeAmount(tree, '250');
    await save(tree);
    expect(texts(tree)).toContain('Pick a category');
    expect(createTransaction).not.toHaveBeenCalled();
    await press(tree, 'Food');
    await save(tree);
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'cash', categoryId: 'food' })
    );
  });

  it('saves a new expense with the remembered account and the picked category, remembers them, and goes back', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'cash', categoryId: 'food' },
    });
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');
    await typeAmount(tree, '250');
    await save(tree);

    expect(createTransaction).toHaveBeenCalledTimes(1);
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'expense', accountId: 'cash', categoryId: 'food', amountMinor: 25000 })
    );
    expect(setAddDefaults).toHaveBeenCalledWith(
      expect.objectContaining({ expense: { accountId: 'cash', categoryId: 'food' } })
    );
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('opens filled in from a notification reply or a Quick Add shortcut', async () => {
    mockParams.current = { amount: '25000', note: 'lunch', categoryId: 'food' };
    const tree = await render();
    await save(tree);
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ amountMinor: 25000, note: 'lunch', categoryId: 'food' })
    );
  });

  it('asks for an amount, then a category, and saves nothing until both are there', async () => {
    const tree = await render();
    await save(tree);
    expect(texts(tree)).toContain('Enter an amount');

    await typeAmount(tree, '120');
    await save(tree);
    expect(texts(tree)).toContain('Pick a category');
    expect(createTransaction).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('saves staged entries together, and after a failure keeps only the ones not saved', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'bank', categoryId: 'food' },
    });
    (createTransaction as jest.Mock).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('disk full'));
    const alert = jest.mocked(showAlert);
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');

    await typeAmount(tree, '100');
    await press(tree, 'Add more');
    await typeAmount(tree, '200');
    await press(tree, 'Add more');
    await save(tree, 'Save 2 entries');

    expect(createTransaction).toHaveBeenCalledTimes(2);
    expect(alert).toHaveBeenCalledWith('Only some entries saved', expect.stringContaining('1 of 2 saved'));
    expect(router.back).not.toHaveBeenCalled();
    // Only the unsaved second entry is left to retry.
    expect(texts(tree)).toContain('Save 1 entry');
    alert.mockRestore();
  });

  it('says only what went wrong when a single entry could not be saved', async () => {
    (createTransaction as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '100');
    await save(tree);
    expect(showAlert).toHaveBeenCalledWith('Entry not saved', 'disk full');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('drops a message about the old type when the type changes', async () => {
    const tree = await render();
    await press(tree, 'Split');
    expect(texts(tree)).toContain('Enter the amount first');
    await press(tree, 'Income');
    expect(texts(tree)).not.toContain('Enter the amount first');
  });

  it('counts only queued entries in the budget’s currency, and shows no sign on a list that nets to zero', async () => {
    jest
      .mocked(listAccounts)
      .mockResolvedValue([
        account('bank', 'Bank'),
        { ...account('usd', 'Dollars'), currency: 'USD' },
      ] as never);
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '100');
    await press(tree, 'Add more');
    const queued = () => tree.root.findByType(AddBudgetCard).props.queued as { accountId: string }[];
    expect(queued().map((r) => r.accountId)).toEqual(['bank']);
    await pressLabelled(tree, 'Account, Bank. Change');
    await press(tree, 'Dollars');
    expect(queued()).toHaveLength(0);

    await pressLabelled(tree, 'Account, Dollars. Change');
    await press(tree, 'Bank');
    await press(tree, 'Income');
    await press(tree, 'Salary');
    await typeAmount(tree, '100');
    await press(tree, 'Add more');
    expect(texts(tree)).toContain('₹0');
    expect(texts(tree)).not.toContain('+₹0');
    jest
      .mocked(listAccounts)
      .mockImplementation(async () => [
        account('bank', 'Bank') as never,
        account('cash', 'Cash', 'cash') as never,
      ]);
  });

  it('a friend entry with no account only adjusts their balance', async () => {
    const tree = await render();
    await press(tree, 'Friend');
    // The only person there is starts picked.
    await typeAmount(tree, '300');
    await save(tree);

    expect(addLedgerEntry).toHaveBeenCalledWith(
      expect.objectContaining({ personId: 'p1', amountMinor: 30000 })
    );
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it('editing updates the transaction instead of creating a new one', async () => {
    mockParams.current = { id: 't1' };
    (getTransactionById as jest.Mock).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: 'Dinner',
      date: '2026-09-20',
    });
    const tree = await render();
    await clearAmount(tree);
    await typeAmount(tree, '500');
    await save(tree, 'Save changes');

    expect(updateTransaction).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({ amountMinor: 50000, categoryId: 'food', note: 'Dinner', date: '2026-09-20' })
    );
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it('editing an entry on an archived account keeps it on that account, not the first one', async () => {
    mockParams.current = { id: 't1' };
    const listAccounts: jest.Mock = jest.requireMock('@/db/ledger').listAccounts;
    const usual = listAccounts.getMockImplementation();
    // The screen reloads on focus, so every load sees the archived accounts.
    listAccounts.mockImplementation(async () => [
      account('bank', 'Bank'),
      account('cash', 'Cash', 'cash'),
      { ...account('old', 'Old card'), archived: true },
      { ...account('gone', 'Other archived'), archived: true },
    ]);
    try {
      (getTransactionById as jest.Mock).mockResolvedValueOnce({
        id: 't1',
        type: 'expense',
        amountMinor: 45000,
        accountId: 'old',
        toAccountId: null,
        categoryId: 'food',
        note: 'Dinner',
        date: '2026-09-20',
      });
      const tree = await render();
      expect(listAccounts).toHaveBeenCalledWith(true);
      expect(texts(tree)).toContain('Old card');
      expect(texts(tree)).not.toContain('Other archived');
      await save(tree, 'Save changes');
      expect(updateTransaction).toHaveBeenCalledWith('t1', expect.objectContaining({ accountId: 'old' }));
    } finally {
      listAccounts.mockImplementation(usual);
    }
  });

  it('a saved split can’t be switched to income: it says why and stays an expense', async () => {
    mockParams.current = { id: 't1' };
    (getTransactionById as jest.Mock).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 10000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
      splitId: 's1',
    });
    const { getSplitParts } = jest.requireMock('@/db/splits');
    (getSplitParts as jest.Mock).mockResolvedValueOnce([
      { id: 't1', categoryId: 'food', amountMinor: 10000 },
      { id: 't2', categoryId: 'travel', amountMinor: 10000 },
    ]);
    const tree = await render();
    await press(tree, 'Income');
    expect(showAlert).toHaveBeenCalledWith('A split can’t change type', expect.any(String));
    expect(texts(tree)).toContain('Split 2 ways');
    expect(updateTransaction).not.toHaveBeenCalled();
  });

  it('deleting from the edit screen goes back and offers an undo that puts the entry back', async () => {
    mockParams.current = { id: 't1' };
    (getTransactionById as jest.Mock).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: 'Dinner',
      date: '2026-09-20',
    });
    const snapshot = { table: 'transactions', row: { id: 't1' } };
    (deleteTransaction as jest.Mock).mockResolvedValueOnce(snapshot);
    const tree = await render();
    act(() => mockHeaderRight.current!.props.onPress());
    const buttons = jest.mocked(showAlert).mock.calls[0][2]!;
    await act(async () => {
      await buttons.find((b) => b.text === 'Delete')!.onPress!();
    });
    expect(deleteTransaction).toHaveBeenCalledWith('t1');
    expect(tree.root.findAll((n) => n.props.done === true)).toHaveLength(0);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(mockShowUndo).toHaveBeenCalledWith('Moved to Recently deleted', expect.any(Function));
    await act(async () => mockShowUndo.mock.calls[0][1]());
    expect(restoreTransaction).toHaveBeenCalledWith(snapshot);
  });

  it('deleting a split from the edit screen undoes the whole split', async () => {
    mockParams.current = { id: 't1' };
    (getTransactionById as jest.Mock).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: 'Dinner',
      date: '2026-09-20',
      splitId: 's1',
    });
    const snapshots = [{ table: 'transactions', row: { id: 't1' } }];
    (deleteSplit as jest.Mock).mockResolvedValueOnce(snapshots);
    await render();
    act(() => mockHeaderRight.current!.props.onPress());
    const buttons = jest.mocked(showAlert).mock.calls[0][2]!;
    await act(async () => {
      await buttons.find((b) => b.text === 'Delete')!.onPress!();
    });
    expect(deleteSplit).toHaveBeenCalledWith('s1');
    expect(mockShowUndo).toHaveBeenCalledWith('Split moved to Recently deleted', expect.any(Function));
    await act(async () => mockShowUndo.mock.calls[0][1]());
    expect(restoreSplit).toHaveBeenCalledWith(snapshots);
  });

  it('adds up a sum typed on the pad', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'bank', categoryId: 'food' },
    });
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');
    await typeAmount(tree, '120+45');
    expect(texts(tree)).toEqual(expect.arrayContaining(['₹165', '120 + 45']));
    await save(tree);
    expect(createTransaction).toHaveBeenCalledWith(expect.objectContaining({ amountMinor: 16500 }));
  });

  it('warns about a likely repeat on the first Save, and saves on the second', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'bank', categoryId: 'food' },
    });
    (findRecentRepeat as jest.Mock).mockResolvedValue({ savedAt: '2026-09-26T08:22:00Z' });
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');
    await typeAmount(tree, '50');
    await save(tree);
    expect(createTransaction).not.toHaveBeenCalled();
    expect(texts(tree).some((t) => t.startsWith('You added ₹50 · Food from Bank at'))).toBe(true);

    await save(tree, 'Save anyway');
    expect(createTransaction).toHaveBeenCalledTimes(1);
    (findRecentRepeat as jest.Mock).mockResolvedValue(null);
  });

  it('forgets the warning once the entry changes', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'bank', categoryId: 'food' },
    });
    (findRecentRepeat as jest.Mock).mockResolvedValueOnce({ savedAt: '2026-09-26T08:22:00Z' });
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');
    await typeAmount(tree, '50');
    await save(tree);
    expect(texts(tree).some((t) => t.startsWith('You added'))).toBe(true);
    await typeAmount(tree, '0');
    expect(texts(tree).some((t) => t.startsWith('You added'))).toBe(false);
    expect(texts(tree).some(isSaveTitle)).toBe(true);
  });

  it('warns when the same entry is already on the list', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'bank', categoryId: 'food' },
    });
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');
    await typeAmount(tree, '80');
    await press(tree, 'Add more');
    await typeAmount(tree, '80');
    await press(tree, 'Add more');
    expect(texts(tree)).toContain('₹80 · Food is already on your list below. Tap again to add it anyway.');
    expect(texts(tree)).toContain('1 ready to save');
    // The list stands above the fields of the next entry, as drawn.
    expect(texts(tree).indexOf('1 ready to save')).toBeLessThan(texts(tree).indexOf('Food'));
  });

  it('uses the account the category was last used with, until you pick one yourself', async () => {
    (getLastAccountForCategory as jest.Mock).mockResolvedValue('cash');
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '60');
    await save(tree);
    expect(createTransaction).toHaveBeenLastCalledWith(expect.objectContaining({ accountId: 'cash' }));

    const tree2 = await render();
    await act(async () => {
      tree2.root
        .find(
          (n) =>
            typeof n.props.accessibilityLabel === 'string' &&
            n.props.accessibilityLabel.startsWith('Account,') &&
            n.props.onPress
        )
        .props.onPress();
    });
    // The row in the Pay from sheet (the account chip on the detail bar can say "Bank" too).
    await act(async () => {
      tree2.root
        .find((n) => n.props.accessibilityLabel === 'Bank, bank' && typeof n.props.onPress === 'function')
        .props.onPress();
      await settle();
    });
    await press(tree2, 'Food');
    await typeAmount(tree2, '60');
    await save(tree2);
    expect(createTransaction).toHaveBeenLastCalledWith(expect.objectContaining({ accountId: 'bank' }));
    (getLastAccountForCategory as jest.Mock).mockResolvedValue(null);
  });

  it('offers to add a person right here when there is nobody yet', async () => {
    const everyone = await (listPeople as jest.Mock)();
    (listPeople as jest.Mock).mockResolvedValue([]);
    const tree = await render();
    await press(tree, 'Friend');
    expect(mockAddPersonVisible.current).toBe(false);
    await act(async () => {
      tree.root
        .find((n) => n.props.title === 'Add a person' && typeof n.props.onPress === 'function')
        .props.onPress();
    });
    expect(mockAddPersonVisible.current).toBe(true);
    (listPeople as jest.Mock).mockResolvedValue(everyone);
  });
  it('opens a transfer into the account a goal follows, from a different account', async () => {
    mockParams.current = { type: 'transfer', toAccountId: 'bank' };
    const tree = await render();
    await typeAmount(tree, '5000');
    await save(tree);
    expect(createTransaction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'transfer',
        accountId: 'cash',
        toAccountId: 'bank',
        amountMinor: 500000,
      })
    );
  });

  it('finds a subcategory by name without opening its parent', async () => {
    const tree = await render();
    expect(texts(tree)).not.toContain('Rapido');
    await pressLabelled(tree, 'All categories');
    await act(async () => {
      tree.root
        .find((n) => n.props.accessibilityLabel === 'Find a category' && n.props.onChangeText)
        .props.onChangeText('rap');
    });
    expect(texts(tree)).toEqual(expect.arrayContaining(['Rapido', 'in Travel']));
    await press(tree, 'Rapido');
    await typeAmount(tree, '126');
    await save(tree);
    expect(createTransaction).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: 'rapido' }));
  });

  it('keeps the expense label draft when Android hides its keyboard', async () => {
    const listeners = new Set<() => void>();
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, fn: () => void) => {
      if (event === 'keyboardDidHide') listeners.add(fn);
      return { remove: () => listeners.delete(fn) };
    }) as never);
    try {
      const tree = await render();
      await pressLabelled(tree, 'Add a label');
      const label = () =>
        tree.root.findAll((n) => n.props.accessibilityLabel === 'Expense label' && n.props.onChangeText)[0];
      await act(async () => label().props.onChangeText('Team lunch'));
      await act(async () => listeners.forEach((fn) => fn()));
      expect(label().props.value).toBe('Team lunch');
    } finally {
      spy.mockRestore();
    }
  });

  it('brings the number pad back when the keyboard is closed while searching or writing a note', async () => {
    // Android can close the keyboard (back gesture, its own down key) without
    // the field ever losing focus — the screen hears it as keyboardDidHide.
    const focused = jest.spyOn(TextInput.State, 'currentlyFocusedInput');
    const original = {} as NonNullable<ReturnType<typeof TextInput.State.currentlyFocusedInput>>;
    focused.mockReturnValue(original);
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    let hideKeyboard: () => void = () => {};
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, fn: () => void) => {
      if (event === 'keyboardDidHide') hideKeyboard = fn;
      return { remove: jest.fn() };
    }) as any);
    try {
      const tree = await render();
      const padKey = () => tree.root.findAll((n) => n.props.accessibilityLabel === '7' && n.props.onPress);
      expect(padKey().length).toBeGreaterThan(0);

      await pressLabelled(tree, 'All categories');
      const search = tree.root.find(
        (n) => n.props.accessibilityLabel === 'Find a category' && n.props.onFocus
      );
      await act(async () => search.props.onFocus());
      expect(padKey()).toHaveLength(0);

      dismiss.mockClear();
      await act(async () => hideKeyboard());
      expect(dismiss).toHaveBeenCalledTimes(1);
      await act(async () => search.props.onFocus());
      focused.mockReturnValue({ ...original } as typeof original);
      await act(async () => hideKeyboard());
      expect(dismiss).toHaveBeenCalledTimes(1);
      expect(padKey().length).toBeGreaterThan(0);
    } finally {
      focused.mockRestore();
      dismiss.mockRestore();
      spy.mockRestore();
    }
  });
});

describe('Add screen — leaving with an unsaved entry', () => {
  it('protects a changed transfer destination and stops asking when reverted', async () => {
    mockParams.current = { id: 't1' };
    jest.mocked(getTransactionById).mockResolvedValueOnce({
      id: 't1',
      type: 'transfer',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: 'cash',
      categoryId: null,
      note: '',
      date: '2026-09-20',
    } as never);
    const tree = await render();
    expect(mockGuard.prevent).toBe(false);
    act(() => tree.root.findByType(TransferAccounts).props.onPickTo('bank'));
    expect(mockGuard.prevent).toBe(true);
    act(() => tree.root.findByType(TransferAccounts).props.onPickTo('cash'));
    expect(mockGuard.prevent).toBe(false);
  });

  it('sends a transfer to the only other account until another is picked', async () => {
    mockParams.current = { type: 'transfer' };
    const tree = await render();
    expect(tree.root.findByType(TransferAccounts).props).toMatchObject({ fromId: 'bank', toId: 'cash' });
    await typeAmount(tree, '500');
    await press(tree, 'Save ₹500');
    expect(createTransaction).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'transfer', accountId: 'bank', toAccountId: 'cash' })
    );
  });

  it('does not send money back to the account it was opened to take it from', async () => {
    mockParams.current = { type: 'transfer', accountId: 'cash' };
    jest
      .mocked(getAddDefaults)
      .mockResolvedValueOnce({ transfer: { accountId: 'bank', toAccountId: 'cash' } } as never);
    const tree = await render();
    expect(tree.root.findByType(TransferAccounts).props).toMatchObject({ fromId: 'cash', toId: 'bank' });
  });

  it('takes a remembered transfer from another account when the one it came from is gone', async () => {
    mockParams.current = { type: 'transfer' };
    jest
      .mocked(getAddDefaults)
      .mockResolvedValueOnce({ transfer: { accountId: 'archived', toAccountId: 'bank' } } as never);
    const tree = await render();
    expect(tree.root.findByType(TransferAccounts).props).toMatchObject({ fromId: 'cash', toId: 'bank' });
  });

  it('keeps money coming in when only a savings account is left to take it from', async () => {
    mockParams.current = { type: 'transfer', toAccountId: 'bank' };
    jest
      .mocked(listAccounts)
      .mockResolvedValue([account('bank', 'Bank'), account('pot', 'Pot', 'savings')] as never);
    try {
      const tree = await render();
      expect(tree.root.findByType(TransferAccounts).props).toMatchObject({ fromId: 'pot', toId: 'bank' });
    } finally {
      jest
        .mocked(listAccounts)
        .mockResolvedValue([account('bank', 'Bank'), account('cash', 'Cash', 'cash')] as never);
    }
  });

  it('does not put the last expense account on both sides when switching to a transfer', async () => {
    mockParams.current = {};
    jest.mocked(getAddDefaults).mockResolvedValueOnce({
      expense: { accountId: 'bank', categoryId: null },
      transfer: { accountId: 'archived', toAccountId: 'bank' },
    } as never);
    const tree = await render();
    act(() =>
      tree.root
        .findAll((n) => n.props.value === 'expense' && typeof n.props.onChange === 'function')[0]
        .props.onChange('transfer')
    );
    expect(tree.root.findByType(TransferAccounts).props).toMatchObject({ fromId: 'cash', toId: 'bank' });
  });

  it('offers to add a second account when there is nowhere to transfer to', async () => {
    mockParams.current = { type: 'transfer' };
    jest.mocked(listAccounts).mockResolvedValueOnce([account('bank', 'Bank')] as never);
    const tree = await render();
    expect(texts(tree)).toContain('Add a second account');
    expect(tree.root.findAllByType(TransferAccounts)).toHaveLength(0);
    expect(pressable(tree, 'Add an account')).toBeTruthy();
  });

  it('asks only for a first account when a transfer has none to choose from', async () => {
    mockParams.current = { type: 'transfer' };
    jest.mocked(listAccounts).mockResolvedValueOnce([]);
    const tree = await render();
    expect(texts(tree)).toContain('Add your first account');
    expect(tree.root.findAllByType(TransferAccounts)).toHaveLength(0);
  });

  it('protects a changed refund flag', async () => {
    mockParams.current = { id: 't1' };
    jest.mocked(getTransactionById).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
      isRefund: false,
    } as never);
    const tree = await render();
    expect(mockGuard.prevent).toBe(false);
    await pressLabelled(tree, 'Money back (a refund)');
    expect(mockGuard.prevent).toBe(true);
    await pressLabelled(tree, 'Money back (a refund)');
    expect(mockGuard.prevent).toBe(false);
  });

  it('protects split allocation changes returned from the split editor', async () => {
    mockParams.current = { id: 't1' };
    jest.mocked(getTransactionById).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 10000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
      splitId: 's1',
    } as never);
    jest.mocked(getSplitParts).mockResolvedValueOnce([
      { id: 't1', categoryId: 'food', amountMinor: 10000 },
      { id: 't2', categoryId: 'travel', amountMinor: 10000 },
    ] as never);
    const tree = await render();
    expect(mockGuard.prevent).toBe(false);
    // The focus hook runs again when load's route dependency changes, as on return from Split.
    finishSplitSession([
      { key: 'new-a', categoryId: 'food', amountText: '' },
      { key: 'new-b', categoryId: 'travel', amountText: '120' },
    ]);
    mockParams.current = { id: 't1', note: 'focus' };
    await act(async () => {
      tree.update(<AddTransactionScreen />);
      await settle();
    });
    expect(mockGuard.prevent).toBe(true);
    act(() => tree.unmount());
  });

  it('says how many saved parts a delete takes, not the parts added since', async () => {
    mockParams.current = { id: 't1' };
    jest.mocked(getTransactionById).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 10000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
      splitId: 's1',
    } as never);
    jest.mocked(getSplitParts).mockResolvedValueOnce([
      { id: 't1', categoryId: 'food', amountMinor: 10000 },
      { id: 't2', categoryId: 'travel', amountMinor: 10000 },
    ] as never);
    const tree = await render();
    finishSplitSession([
      { key: 'a', categoryId: 'food', amountText: '' },
      { key: 'b', categoryId: 'travel', amountText: '50' },
      { key: 'c', categoryId: 'rent', amountText: '30' },
    ]);
    mockParams.current = { id: 't1', note: 'focus' };
    await act(async () => {
      tree.update(<AddTransactionScreen />);
      await settle();
    });
    act(() => mockHeaderRight.current!.props.onPress());
    const [title, message] = jest.mocked(showAlert).mock.calls.at(-1)!;
    expect(title).toBe('Delete this split payment?');
    expect(message).toMatch(/^All 2 parts move/);
    act(() => tree.unmount());
  });

  it('protects changes to an existing split amount', async () => {
    mockParams.current = { id: 't1' };
    jest.mocked(getTransactionById).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 10000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: '',
      date: '2026-09-20',
      splitId: 's1',
    } as never);
    jest.mocked(getSplitParts).mockResolvedValueOnce([
      { id: 't1', categoryId: 'food', amountMinor: 10000 },
      { id: 't2', categoryId: 'travel', amountMinor: 10000 },
    ] as never);
    const tree = await render();
    expect(mockGuard.prevent).toBe(false);
    await clearAmount(tree);
    await typeAmount(tree, '300');
    expect(mockGuard.prevent).toBe(true);
  });

  it('lets a blank new entry go, and asks once something is typed', async () => {
    const tree = await render();
    expect(mockGuard.prevent).toBe(false);
    await typeAmount(tree, '120');
    expect(mockGuard.prevent).toBe(true);
  });

  it('stops asking once the amount is cleared again', async () => {
    const tree = await render();
    await typeAmount(tree, '5');
    await act(async () => {
      tree.root
        .find((n) => n.props.accessibilityLabel === 'delete' && typeof n.props.onLongPress === 'function')
        .props.onLongPress();
    });
    expect(mockGuard.prevent).toBe(false);
  });

  it('Keep editing stays; Discard dispatches the blocked action and leaves', async () => {
    const tree = await render();
    await typeAmount(tree, '120');
    const action = { type: 'GO_BACK' };
    act(() => mockGuard.onBlocked({ data: { action } }));
    const alert = jest.mocked(showAlert);
    expect(alert).toHaveBeenCalledWith('Leave this entry?', expect.any(String), expect.any(Array));
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => b.text)).toEqual(['Keep editing', 'Keep draft', 'Discard']);

    await act(async () => buttons.find((b) => b.text === 'Keep editing')!.onPress?.());
    expect(mockDispatch).not.toHaveBeenCalled();

    await act(async () => buttons.find((b) => b.text === 'Discard')!.onPress!());
    expect(mockDispatch).toHaveBeenCalledWith(action);
    expect(mockGuard.prevent).toBe(false);
  });

  it('does not ask after a save', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'cash', categoryId: 'food' },
    });
    const tree = await render();
    await press(tree, 'Food');
    await typeAmount(tree, '120');
    expect(mockGuard.prevent).toBe(true);
    await save(tree);
    expect(createTransaction).toHaveBeenCalledTimes(1);
    expect(mockGuard.prevent).toBe(false);
  });

  it('does not ask on an unchanged edit', async () => {
    mockParams.current = { id: 't1' };
    (getTransactionById as jest.Mock).mockResolvedValueOnce({
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: 'Dinner',
      date: '2026-09-20',
    });
    await render();
    expect(mockGuard.prevent).toBe(false);
  });
});

describe('Add screen — money back', () => {
  it('saves a refund as money in, against the spending category, and says so on the card', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'bank', categoryId: 'food' },
    });
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');
    await typeAmount(tree, '250');
    await act(async () => {
      tree.root
        .find(
          (n) =>
            n.props.accessibilityLabel === 'Money back (a refund)' && typeof n.props.onPress === 'function'
        )
        .props.onPress();
    });
    expect(texts(tree)).toContain('Money back');
    expect(texts(tree)).toContain('on Food · into Bank · today');
    await save(tree, 'Save refund');
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'income', isRefund: true, categoryId: 'food', amountMinor: 25000 })
    );
    // Money back is not income: Income keeps the account it remembers.
    expect(setAddDefaults).toHaveBeenLastCalledWith({ expense: { accountId: 'bank', categoryId: 'food' } });
  });

  it('opens as a refund from "Got money back", with the category and note filled in', async () => {
    mockParams.current = {
      type: 'expense',
      refund: '1',
      categoryId: 'food',
      accountId: 'bank',
      note: 'Amazon return',
    };
    const tree = await render();
    await typeAmount(tree, '100');
    await save(tree, 'Save refund');
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'income', isRefund: true, categoryId: 'food', note: 'Amazon return' })
    );
  });
  it('opens the split page with this payment, its category holding all of it', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'cash', categoryId: 'food' },
    });
    const tree = await render();
    // Add opens with no category picked; this entry is Food.
    await press(tree, 'Food');
    await typeAmount(tree, '2400');
    await act(async () => {
      tree.root
        .find(
          (n) => n.props.accessibilityLabel === 'Split this payment' && typeof n.props.onPress === 'function'
        )
        .props.onPress();
    });
    expect(router.push).toHaveBeenCalledWith('/split');
    const session = getSplitSession()!;
    expect(session.totalMinor).toBe(240000);
    expect(session.meta).toBe('Cash · Today');
    expect(session.parts.map((p) => p.categoryId)).toEqual(['food']);
    expect(session.categories.every((c) => c.kind === 'expense')).toBe(true);
  });

  it('takes the split page’s parts back on Done and saves them as one split', async () => {
    (getAddDefaults as jest.Mock).mockResolvedValueOnce({
      expense: { accountId: 'cash', categoryId: 'food' },
    });
    mockParams.current = { amount: '240000' };
    openSplitSession({ totalMinor: 240000, currency: 'INR', meta: '', categories: [], parts: [] });
    finishSplitSession([
      { key: 'a', categoryId: 'food', amountText: '' },
      { key: 'b', categoryId: 'travel', amountText: '500' },
    ]);
    const tree = await render();
    expect(texts(tree)).toContain('Split 2 ways');
    await save(tree, 'Save split');
    expect(saveSplit).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: 'cash',
        parts: [
          { categoryId: 'food', amountMinor: 190000 },
          { categoryId: 'travel', amountMinor: 50000 },
        ],
      })
    );
  });
});

it('keeps invalid actions visibly disabled and preserves pad hide/show and valid saving', async () => {
  const tree = await render();
  const saveButton = () =>
    tree.root.find((n) => isSaveTitle(n.props.title) && typeof n.props.onPress === 'function');
  expect(saveButton().props.disabled).toBe(true);
  expect(pressable(tree, 'Add more').props.disabled).toBe(true);
  await pressLabelled(tree, 'Hide pad');
  await pressLabelled(tree, 'Show number pad');
  await press(tree, 'Food');
  await typeAmount(tree, '120');
  expect(saveButton().props.disabled).toBe(false);
  expect(pressable(tree, 'Add more').props.disabled).toBe(false);
});

it('resumes an unfinished entry only after a tap and clears its draft after saving', async () => {
  const { readEntryDraft, writeEntryDraft, writeEntryDraftOn } = require('@/db/entryDraft');
  readEntryDraft.mockResolvedValueOnce({
    type: 'expense',
    expr: '270',
    accountId: 'cash',
    toAccountId: 'unused-transfer-account',
    categoryId: 'food',
    note: 'Recovered lunch',
    paymentMode: 'upi',
    date: '2026-10-19',
    personId: 'unused-person',
    friendSign: 1,
    friendAccountId: 'unused-friend-account',
    refund: false,
    rows: [],
    splitParts: null,
  });
  const tree = await render();
  try {
    expect(texts(tree)).toContain('You have an unfinished entry');
    expect(createTransaction).not.toHaveBeenCalled();
    await press(tree, 'Resume');
    await save(tree);
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        amountMinor: 27000,
        accountId: 'cash',
        categoryId: 'food',
        date: '2026-10-19',
        paymentMode: 'upi',
        note: 'Recovered lunch',
      })
    );
    expect(writeEntryDraft).toHaveBeenLastCalledWith(expect.objectContaining({ note: 'Recovered lunch' }));
    // The draft goes in the same write as the entry, so it can't outlive it.
    const tx = {} as never;
    await jest.mocked(createTransaction).mock.calls[0][0].afterWrite!(tx);
    expect(writeEntryDraftOn).toHaveBeenLastCalledWith(tx, null);
  } finally {
    act(() => tree.unmount());
  }
});

it('asks before a resumed draft takes the place of what was typed since', async () => {
  const { readEntryDraft } = require('@/db/entryDraft');
  readEntryDraft.mockResolvedValueOnce({
    type: 'expense',
    expr: '270',
    accountId: 'cash',
    toAccountId: null,
    categoryId: 'food',
    note: '',
    paymentMode: null,
    date: '2026-10-19',
    personId: null,
    friendSign: 1,
    friendAccountId: null,
    refund: false,
    rows: [],
    splitParts: null,
  });
  const tree = await render();
  try {
    await press(tree, 'Food');
    await typeAmount(tree, '120');
    jest.mocked(showAlert).mockClear();
    await press(tree, 'Resume');
    expect(showAlert).toHaveBeenCalledWith('Replace this entry?', expect.any(String), expect.any(Array));
    // Still unanswered: both the typed entry and the draft are there.
    expect(texts(tree)).toContain('You have an unfinished entry');
    const buttons = jest.mocked(showAlert).mock.calls[0][2]!;
    await act(async () => buttons.find((b) => b.text === 'Use the draft')!.onPress!());
    await save(tree);
    expect(createTransaction).toHaveBeenCalledTimes(1);
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ amountMinor: 27000, date: '2026-10-19' })
    );
  } finally {
    act(() => tree.unmount());
  }
});

it('keeps account selection without showing payment-method controls', async () => {
  const tree = await render();
  try {
    expect(JSON.stringify(tree.toJSON())).not.toContain('Payment method');
    expect(JSON.stringify(tree.toJSON())).not.toContain('Not recorded');
    expect(JSON.stringify(tree.toJSON())).toContain('Bank');
  } finally {
    act(() => tree.unmount());
  }
});

it('confirms a far-future staged entry even when the current form date was changed back', async () => {
  const { AddSheets } = require('./AddSheets');
  const { toLocalIsoDate, addDaysToIsoDate } = require('@/lib/date');
  const today = toLocalIsoDate(new Date());
  const future = addDaysToIsoDate(today, 8);
  const tree = await render();
  try {
    await press(tree, 'Food');
    await typeAmount(tree, '100');
    act(() => tree.root.findByType(AddSheets).props.calendar.onPick(future));
    await press(tree, 'Add more');
    act(() => tree.root.findByType(AddSheets).props.calendar.onPick(today));
    await save(tree, 'Save 1 entry');
    expect(createTransaction).not.toHaveBeenCalled();
    expect(jest.mocked(showAlert).mock.calls.some(([title]) => title.startsWith('Save it for'))).toBe(true);
  } finally {
    act(() => tree.unmount());
  }
});

it('treats a split as saved even if its optional highlight lookup fails', async () => {
  mockParams.current = { amount: '10000' };
  openSplitSession({ totalMinor: 10000, currency: 'INR', meta: '', categories: [], parts: [] });
  finishSplitSession([
    { key: 'a', categoryId: 'food', amountText: '' },
    { key: 'b', categoryId: 'travel', amountText: '40' },
  ]);
  const tree = await render();
  try {
    jest
      .mocked(require('@/db/splits').getSplitParts)
      .mockRejectedValueOnce(new Error('read failed after commit'));
    await save(tree, 'Save split');
    expect(saveSplit).toHaveBeenCalledTimes(1);
    expect(router.back).toHaveBeenCalled();
    expect(texts(tree)).not.toContain('read failed after commit');
  } finally {
    act(() => tree.unmount());
  }
});

it('keeps the form and writes no money if save preparation fails, then permits a safe retry', async () => {
  const { writeEntryDraft } = require('@/db/entryDraft');
  const previous = writeEntryDraft.getMockImplementation();
  mockParams.current = { amount: '10000', categoryId: 'food' };
  const tree = await render();
  try {
    writeEntryDraft.mockRejectedValueOnce(new Error('draft storage unavailable'));
    await save(tree);
    expect(createTransaction).not.toHaveBeenCalled();
    expect(texts(tree).join(' ')).toContain('Couldn’t prepare this save');
    await save(tree);
    expect(createTransaction).toHaveBeenCalledTimes(1);
  } finally {
    act(() => tree.unmount());
    writeEntryDraft.mockImplementation(previous);
  }
});

it('does not navigate back again when a save completes after leaving Add', async () => {
  const changed = jest.spyOn(require('@/lib/dataEvents'), 'emitTransactionsChanged');
  let finish!: (value: unknown) => void;
  jest.mocked(createTransaction).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve as typeof finish;
      })
  );
  mockParams.current = { amount: '10000', categoryId: 'food' };
  const tree = await render();
  let pending!: Promise<void>;
  await act(async () => {
    const saveButton = tree.root.find(
      (n) => isSaveTitle(n.props.title) && typeof n.props.onPress === 'function'
    );
    pending = saveButton.props.onPress();
    await settle();
  });
  act(() => tree.unmount());
  await act(async () => {
    finish({ id: 'saved-after-leave' });
    await pending;
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
  expect(createTransaction).toHaveBeenCalledTimes(1);
  expect(router.back).not.toHaveBeenCalled();
  expect(changed).toHaveBeenCalledTimes(1);
  changed.mockRestore();
});

describe('Add screen — an entry that looks like a scheduled payment', () => {
  afterEach(() => {
    mockDue.current = null;
  });
  const answer = async (tree: ReactTestRenderer, text: string) => {
    const [title, , buttons] = jest.mocked(showAlert).mock.calls.at(-1)!;
    expect(title).toBe('Is this your Rent?');
    await act(async () => buttons!.find((b) => b.text === text)!.onPress!());
    return tree;
  };

  it('saves nothing when the question is put away, and can be saved after', async () => {
    mockDue.current = {
      ruleId: 'r1',
      name: 'Rent',
      dueDate: '2030-01-31',
      nextDate: '2030-02-28',
      oneOff: {},
    };
    mockParams.current = { type: 'transfer' };
    const tree = await render();
    await typeAmount(tree, '500');
    const saves = jest.mocked(createTransaction).mock.calls.length;
    await press(tree, 'Save ₹500');
    await answer(tree, 'Cancel');
    expect(createTransaction).toHaveBeenCalledTimes(saves);
    await press(tree, 'Save ₹500');
    await answer(tree, 'Yes, it is');
    expect(createTransaction).toHaveBeenCalledTimes(saves + 1);
    expect(jest.mocked(createTransaction).mock.calls.at(-1)![0]).toMatchObject({
      settles: { ruleId: 'r1', dueDate: '2030-01-31' },
    });
  });
});

it('puts a schedule changed with an edit back when that edit is undone', async () => {
  const putBack = jest.fn(async () => {});
  const ask = jest
    .spyOn(require('@/features/recurring/askFutureOnes'), 'askFutureOnes')
    .mockResolvedValue(putBack);
  try {
    mockParams.current = { id: 't1' };
    const rent = {
      id: 't1',
      type: 'expense',
      amountMinor: 45000,
      accountId: 'bank',
      toAccountId: null,
      categoryId: 'food',
      note: 'Rent',
      date: '2026-09-20',
      ruleId: 'r1',
    };
    (getTransactionById as jest.Mock).mockResolvedValueOnce(rent);
    const tree = await render();
    await clearAmount(tree);
    await typeAmount(tree, '500');
    await save(tree, 'Save changes');
    expect(ask).toHaveBeenCalledWith(rent, expect.objectContaining({ amountMinor: 50000 }));
    await mockShowUndo.mock.calls.at(-1)![1]();
    expect(putBack).toHaveBeenCalledTimes(1);
  } finally {
    ask.mockRestore();
  }
});

describe('Undo after saving an edit', () => {
  const opened = {
    id: 't1',
    type: 'expense',
    amountMinor: 45000,
    accountId: 'bank',
    toAccountId: null,
    categoryId: 'food',
    note: '',
    date: '2026-09-20',
  };
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams.current = { id: 't1' };
  });
  afterEach(() => (mockParams.current = {}));

  it('takes one entry back to what it opened with', async () => {
    const ledger = jest.requireMock('@/db/ledger');
    const saved = { ...opened, note: 'Saved' };
    ledger.getTransactionById.mockResolvedValueOnce(opened);
    ledger.updateTransaction.mockResolvedValueOnce(saved);
    const tree = await render();
    await save(tree, 'Save changes');
    expect(mockShowUndo).toHaveBeenCalledWith('Changes saved', expect.any(Function));
    await act(async () => mockShowUndo.mock.calls[0][1]());
    expect(ledger.undoTransactionEdit).toHaveBeenCalledWith(opened, saved);
    act(() => tree.unmount());
  });

  it('takes a split back with the parts it saved, and offers nothing when the save fails', async () => {
    const splits = jest.requireMock('@/db/splits');
    const parts = [
      { id: 't1', categoryId: 'food', amountMinor: 10000 },
      { id: 't2', categoryId: 'travel', amountMinor: 10000 },
    ];
    jest.requireMock('@/db/ledger').getTransactionById.mockResolvedValueOnce({
      ...opened,
      amountMinor: 10000,
      splitId: 's1',
    });
    splits.getSplitParts.mockResolvedValueOnce(parts);
    splits.saveSplit.mockRejectedValueOnce(new Error('disk full'));
    const tree = await render();
    await save(tree, 'Save changes');
    expect(texts(tree)).toContain('disk full');
    expect(mockShowUndo).not.toHaveBeenCalled();
    const old = [{ table: 'transactions', row: { id: 't1' } }];
    const now = [{ id: 'n1' }];
    splits.saveSplit.mockImplementationOnce(async (input: { onReplaced: (rows: unknown[]) => void }) => {
      input.onReplaced(old);
      return 's1';
    });
    splits.getSplitParts.mockResolvedValueOnce(now);
    await save(tree, 'Save changes');
    await act(async () => mockShowUndo.mock.calls[0][1]());
    expect(splits.undoSplitEdit).toHaveBeenCalledWith('s1', old, now);
    act(() => tree.unmount());
  });
});
