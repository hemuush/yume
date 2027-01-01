/**
 * The + long-press "Log again" sheet: one tap saves for today and offers Undo (deleting exactly that entry);
 * Home/Activity are told to refresh both times; a double tap can't log twice.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';

// First render loads RN's component tree, which can top Jest's 5s default on a cold parallel run (CI).
// Generous, not slow.
jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
// The way into Add follows the person's choice of form or chat (openAdd has its own tests).
jest.mock('@/lib/openAdd', () => ({ openAdd: jest.fn(async () => {}) }));
jest.mock('@/lib/haptics', () => ({ haptics: { confirm: jest.fn(), tap: jest.fn(), warn: jest.fn() } }));
const mockShowUndo = jest.fn();
let mockHideAmounts = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHideAmounts }) }));
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
jest.mock('@/components/ActionSheet', () => ({
  // Render each item as a plain pressable stub the test can find by its words and amount.
  ActionSheet: ({ items, subtitle }: any) => {
    const { View, Text, Pressable } = require('react-native');
    return (
      <View>
        <Text>{subtitle}</Text>
        {items.map((i: any) => (
          <View key={i.key}>
            <Pressable
              accessibilityLabel={[i.label, i.amount].filter(Boolean).join(' · ')}
              onPress={i.onPress}
            />
            {i.pin && <Pressable accessibilityLabel={i.pin.label} onPress={i.pin.onPress} />}
          </View>
        ))}
      </View>
    );
  },
}));
const metro = {
  type: 'expense',
  accountId: 'acc-1',
  accountCurrency: 'INR',
  categoryId: 'cat-1',
  categoryName: 'Transport',
  categoryIcon: 'car',
  categoryColor: '#8FCBFF',
  amountMinor: 15000,
  note: 'Metro',
  timesLogged: 6,
};
const mockDue = { current: null as null | object };
jest.mock('@/db/dueRule', () => ({
  findDueRule: async () => mockDue.current,
  unsettleOccurrence: jest.fn(async () => {}),
}));
const mockPins: { current: any[] } = { current: [] };
jest.mock('@/db/settings', () => ({
  ...jest.requireActual('@/db/currencyCache'),
  getPinnedRepeats: jest.fn(async () => mockPins.current),
  setRepeatPinned: jest.fn(async (entry: any, on: boolean) => (mockPins.current = on ? [entry] : [])),
  repeatKey: (e: any) => `${e.type}:${e.accountId}:${e.categoryId}:${e.amountMinor}`,
}));
jest.mock('@/db/ledger', () => ({
  getPinnedEntries: jest.fn(async (pins: unknown[]) => pins),
  getRepeatEntries: jest.fn(async () => [metro]),
  createTransaction: jest.fn(async () => ({ id: 'tx-new' })),
  deleteTransaction: jest.fn(async () => ({})),
}));
jest.mock('@/lib/dataEvents', () => ({ emitTransactionsChanged: jest.fn() }));

import { RepeatEntrySheet, repeatEntryLabel } from './RepeatEntrySheet';
import { createTransaction, deleteTransaction, getRepeatEntries } from '@/db/ledger';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { openAdd } from '@/lib/openAdd';
import { formatMoney } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<RepeatEntrySheet visible onClose={() => {}} />);
  });
  return tree;
}
/** One macrotask: lets every already-queued promise (the mocks resolve immediately) finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.find((n) => n.props.accessibilityLabel === label && n.props.onPress);

// Preloads RN's lazily-required components once with a generous budget: on a cold parallel run (CI) their
// first load can outlast one test's time limit and fail this file intermittently.
beforeAll(async () => {
  await render();
}, 180000);

describe('RepeatEntrySheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHideAmounts = false;
  });

  it('keeps sensitive repeat amounts out of visible and accessible shortcuts while hidden', async () => {
    mockHideAmounts = true;
    const entry = { ...metro, isSensitive: true };
    (getRepeatEntries as jest.Mock).mockResolvedValueOnce([entry]);
    const tree = await render();
    expect(
      tree.root.findAll((n) => n.props.accessibilityLabel === repeatEntryLabel(entry as any))
    ).toHaveLength(0);
    expect(repeatEntryLabel(entry as any, true)).toContain('••••');
    expect(repeatEntryLabel(entry as any, true)).not.toContain(formatMoney(entry.amountMinor));
    act(() => tree.unmount());
  });

  it('does not promise entries when every one of them is hidden', async () => {
    mockHideAmounts = true;
    (getRepeatEntries as jest.Mock).mockResolvedValueOnce([{ ...metro, isSensitive: true }]);
    const tree = await render();
    expect(tree.root.findAll((n) => n.props.subtitle === 'Saved for today')).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('labels an entry with its note (or category) and amount in the account’s currency', () => {
    expect(repeatEntryLabel(metro as any)).toBe(`Metro · ${formatMoney(15000, 'INR')}`);
    expect(repeatEntryLabel({ ...metro, note: '  ' } as any)).toBe(
      `Transport · ${formatMoney(15000, 'INR')}`
    );
  });

  it('names an amount with paise exactly, as it will be logged', () => {
    expect(repeatEntryLabel({ ...metro, amountMinor: 1250 } as any)).toBe('Metro · ₹12.50');
  });

  it('one tap logs it for today, refreshes screens, and offers an Undo that deletes exactly it', async () => {
    const tree = await render();
    await act(async () => {
      byLabel(tree, repeatEntryLabel(metro as any)).props.onPress();
      await settle(); // onPress fires `void logAgain()` — wait for it
    });
    expect(createTransaction).toHaveBeenCalledWith({
      type: 'expense',
      accountId: 'acc-1',
      categoryId: 'cat-1',
      amountMinor: 15000,
      date: toLocalIsoDate(new Date()),
      note: 'Metro',
    });
    expect(emitTransactionsChanged).toHaveBeenCalledTimes(1);
    expect(mockShowUndo).toHaveBeenCalledTimes(1);

    const undo = mockShowUndo.mock.calls[0][1];
    await act(async () => {
      await undo();
    });
    // Taking back a "Log again" isn't a delete to find later, so it skips Recently deleted.
    expect(deleteTransaction).toHaveBeenCalledWith('tx-new', { keep: false });
    expect(emitTransactionsChanged).toHaveBeenCalledTimes(2);
  });

  it('a double tap logs it only once', async () => {
    const tree = await render();
    const row = byLabel(tree, repeatEntryLabel(metro as any));
    await act(async () => {
      row.props.onPress();
      row.props.onPress();
      await settle();
    });
    expect(createTransaction).toHaveBeenCalledTimes(1);
  });

  it('says nothing about an empty list until the entries have been read', async () => {
    let answer!: (list: unknown[]) => void;
    (getRepeatEntries as jest.Mock).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const tree = await render();
    const says = (text: string) => tree.root.findAll((n) => n.props.subtitle === text).length > 0;
    expect(says('Entries you log often will show up here')).toBe(false);
    await act(async () => answer([]));
    expect(says('Entries you log often will show up here')).toBe(true);
    await act(async () => tree.unmount());
  });

  it('pins an entry without logging it, and shows it once', async () => {
    const tree = await render();
    await act(async () => {
      byLabel(tree, 'Pin Metro').props.onPress();
      await settle();
    });
    expect(createTransaction).not.toHaveBeenCalled();
    expect(byLabel(tree, 'Unpin Metro')).toBeTruthy();
    expect(byLabel(tree, repeatEntryLabel(metro as any))).toBeTruthy();
    mockPins.current = [];
    act(() => tree.unmount());
  });

  it('always offers a way into the full Add screen', async () => {
    const tree = await render();
    act(() => byLabel(tree, 'Open Add screen').props.onPress());
    expect(openAdd).toHaveBeenCalledTimes(1);
  });
});

describe('an entry that looks like a scheduled payment', () => {
  const due = { ruleId: 'r1', name: 'Metro pass', dueDate: '2027-01-31', nextDate: '2027-02-28', oneOff: {} };
  const answer = async (text: string) => {
    const dialog = jest
      .spyOn(require('@/components/AppDialog'), 'showAlert')
      .mockImplementation((...a: unknown[]) =>
        (a[2] as { text: string; onPress: () => void }[]).find((b) => b.text === text)!.onPress()
      );
    mockDue.current = due;
    (createTransaction as jest.Mock).mockClear();
    mockShowUndo.mockClear();
    const tree = await render();
    try {
      await act(async () => {
        byLabel(tree, repeatEntryLabel(metro as any)).props.onPress();
        await settle();
      });
    } finally {
      mockDue.current = null;
      dialog.mockRestore();
      act(() => tree.unmount());
    }
  };

  it('logs nothing when the question is put away', async () => {
    await answer('Cancel');
    expect(createTransaction).not.toHaveBeenCalled();
    expect(mockShowUndo).not.toHaveBeenCalled();
  });

  it('logs it on its own, or as that payment with an undo that makes it due again', async () => {
    const { unsettleOccurrence } = require('@/db/dueRule');
    await answer('No, it’s separate');
    expect((createTransaction as jest.Mock).mock.calls[0][0].settles).toBeUndefined();
    await mockShowUndo.mock.calls[0][1]();
    expect(unsettleOccurrence).not.toHaveBeenCalled();
    await answer('Yes, it is');
    expect((createTransaction as jest.Mock).mock.calls[0][0].settles).toMatchObject({ ruleId: 'r1' });
    await mockShowUndo.mock.calls[0][1]();
    expect(unsettleOccurrence).toHaveBeenCalledWith(due);
  });
});
