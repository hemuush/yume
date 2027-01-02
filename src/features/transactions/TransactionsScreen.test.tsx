/**
 * Activity assembled: when the period-totals query fails, the list still shows (with a note) instead of the
 * skeleton hanging forever.
 */
import { Profiler } from 'react';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text, BackHandler } from 'react-native';
import type { Account, Category, Transaction } from '@/types';

jest.setTimeout(60000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/AppHeader', () => ({
  HeaderIconButton: () => null,
}));
// What the screen asks of its swipes: the week block's pager and the two drags (the period pill's, then the entries').
const mockPagerArgs: { onStep?: (dir: -1 | 1) => void; canBack?: boolean; canForward?: boolean } = {};
const mockDragCalls: { onStep: (dir: -1 | 1) => void; canForward: boolean; canBack?: boolean }[] = [];
jest.mock('@/hooks/useSwipePager', () => {
  const actual = jest.requireActual('@/hooks/useSwipePager');
  return {
    ...actual,
    useSwipePager: (args: typeof mockPagerArgs) => (
      Object.assign(mockPagerArgs, args),
      actual.useSwipePager(args)
    ),
  };
});
jest.mock('@/hooks/useSwipeDrag', () => {
  const actual = jest.requireActual('@/hooks/useSwipeDrag');
  return {
    useSwipeDrag: (onStep: (dir: -1 | 1) => void, canForward: boolean, canBack?: boolean) => {
      mockDragCalls.push({ onStep, canForward, canBack });
      return actual.useSwipeDrag(onStep, canForward, canBack);
    },
  };
});
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/CountUpAmount', () => ({ CountUpAmount: () => null }));
let mockFocused = true;
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { setParams: jest.fn(), push: jest.fn(), navigate: jest.fn() },
  useIsFocused: () => mockFocused,
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ getState: () => ({ routes: [], index: 0 }) }),
  useFocusEffect: (cb: () => void) =>
    require('react').useEffect(() => (mockFocused ? cb() : undefined), [cb, mockFocused]),
}));
// Sheets render only while open; the real one needs the keyboard controller's native module.
jest.mock('@/components/ModalSheet', () => ({ ModalSheet: () => null, SheetFooter: () => null }));
jest.mock('@/features/transactions/TransactionsSkeleton', () => ({
  TransactionsSkeleton: () => require('react').createElement(require('react-native').Text, null, 'SKELETON'),
}));
jest.mock('@/components/UndoToast', () => ({
  useUndoToast: () => ({ show: jest.fn() }),
  useUndoToastLift: () => {},
}));
const mockTurnKeys: string[] = [];
jest.mock('@/features/transactions/useListTurn', () => ({
  useListTurn: (periodKey: string) => {
    mockTurnKeys.push(periodKey);
    return { listStyle: undefined, coverStyle: undefined };
  },
}));
const mockComparison: { fail: boolean; wait?: Promise<void> } = { fail: true };
const mockLedger = {
  transactions: [] as Transaction[],
  accounts: [{ id: 'bank', name: 'Bank', type: 'bank' }] as Account[],
  categories: [] as Category[],
};
const mockSearchTransactions = jest.fn(async (..._args: unknown[]): Promise<Transaction[]> => []);
jest.mock('@/db/reports', () => ({
  getRangeComparison: async () => {
    await mockComparison.wait;
    if (mockComparison.fail) throw new Error('db locked');
    const empty = {
      incomeMinor: 0,
      expenseMinor: 0,
      netMinor: 0,
      savingsContributionMinor: 0,
      categoryBreakdown: [],
      incomeBreakdown: [],
    };
    return { period: 'week', current: empty, previous: empty, incomeChangePct: null, expenseChangePct: null };
  },
}));
jest.mock('./useLastEntryDay', () => ({ useLastEntryDay: () => null }));
jest.mock('@/db/ledger', () => ({
  listTransactions: jest.fn(async () => mockLedger.transactions),
  listAccounts: async () => mockLedger.accounts,
  listCategories: async () => mockLedger.categories,
  searchTransactions: (...args: unknown[]) => mockSearchTransactions(...args),
  getSearchTotals: jest.fn(async () => null),
  setDayOrder: jest.fn(),
}));

import TransactionsScreen from '../../../app/(tabs)/transactions';

// Only the words of each Text: a nested Text (the date after a day's name) is listed on its own.
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) =>
    ([] as unknown[])
      .concat(t.props.children)
      .filter((c) => typeof c === 'string' || typeof c === 'number')
      .join('')
  );

// Unmounted after each test, so the list's own batching timers don't fire once the test is over.
let mounted: ReactTestRenderer | null = null;
afterEach(() => {
  jest.restoreAllMocks();
  if (mounted) act(() => mounted!.unmount());
  mounted = null;
  mockParams = {};
  mockFocused = true;
  mockLedger.transactions = [];
  mockLedger.accounts = [{ id: 'bank', name: 'Bank', type: 'bank' }] as Account[];
  mockLedger.categories = [];
  mockSearchTransactions.mockReset();
  mockSearchTransactions.mockResolvedValue([]);
});

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<TransactionsScreen />);
  });
  mounted = tree;
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}

it.each([
  { tracked: true, failed: false, reads: 1 },
  { tracked: true, failed: true, reads: 2 },
  { tracked: false, failed: false, reads: 2 },
])(
  'reuses only a successful, tracked prefetch on focus (tracked=$tracked, failed=$failed)',
  async ({ tracked, failed, reads }) => {
    jest.spyOn(require('@/db/dataVersion'), 'isDataVersionTracked').mockReturnValue(tracked);
    mockComparison.fail = failed;
    const read = jest.requireMock('@/db/ledger').listTransactions;
    read.mockClear();
    mockFocused = false;
    const tree = await render();
    expect(read).toHaveBeenCalledTimes(1);
    const { SolidFade } = require('@/components/SolidFade');
    const { ActivityHero } = require('./ActivityHero');
    const card = tree.root.findByType(ActivityHero);
    expect(tree.root.findByType(SolidFade).props.play).toBe(false);
    mockFocused = true;
    await act(async () => {
      tree.update(<TransactionsScreen />);
    });
    expect(read).toHaveBeenCalledTimes(reads);
    expect(tree.root.findByType(SolidFade).props.play).toBe(true);
    expect(tree.root.findByType(ActivityHero)).toBe(card);
    // Leaving the tab and coming back does not take the fade away and play it again.
    mockFocused = false;
    await act(async () => {
      tree.update(<TransactionsScreen />);
    });
    expect(tree.root.findByType(SolidFade).props.play).toBe(true);
  }
);

it('opens the new week directly when the prefetched tab crosses a month boundary', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 23), advanceTimers: true });
  try {
    mockFocused = false;
    mockComparison.fail = false;
    const tree = await render();
    const read = jest.requireMock('@/db/ledger').listTransactions;
    read.mockClear();
    jest.setSystemTime(new Date(2027, 0, 1, 1));
    mockFocused = true;
    await act(async () => {
      tree.update(<TransactionsScreen />);
    });
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith({ fromDate: '2027-01-01', toDate: '2027-01-02' });
  } finally {
    jest.useRealTimers();
  }
});

it('keeps the initial header inset balanced and the live week mounted through layout changes', async () => {
  const { StyleSheet } = require('react-native');
  const { SkyHeader } = require('@/components/SkyHeader');
  const { ActivityPager } = require('./ActivityPager');
  const { ActivityWeekStrip } = require('./ActivityWeekStrip');
  const { ActivityPicture } = require('./ActivityPicture');
  const { ActivityHero } = require('./ActivityHero');
  mockComparison.fail = false;
  const tree = await render();
  const liveWeek = () => tree.root.findAllByType(ActivityWeekStrip).find((node) => !node.props.inert)!;
  const initial = liveWeek();
  const originalCard = tree.root.findByType(ActivityHero).props;
  const key = originalCard.periodKey;
  expect(tree.root.findByType(ActivityPicture).props.periodKey).toBe(key);
  const header = () => tree.root.findByType(SkyHeader);
  const assertSpacing = () => {
    const root = header().findAll(
      (n) =>
        typeof n.props.onLayout === 'function' &&
        StyleSheet.flatten(n.props.style)?.marginBottom === -header().props.listInset
    )[0];
    const list = tree.root.findAll((n) => n.props.ListHeaderComponent && n.props.contentContainerStyle)[0];
    expect(StyleSheet.flatten(root.props.style).position).not.toBe('absolute');
    expect(
      StyleSheet.flatten(root.props.style).marginBottom + list.props.contentContainerStyle.paddingTop
    ).toBe(0);
  };
  assertSpacing();
  for (const width of [328, 0, 392]) {
    const clip = tree.root
      .findByType(ActivityPager)
      .findAll((n) => typeof n.props.onLayout === 'function')[0];
    await act(async () => {
      clip.props.onLayout({ nativeEvent: { layout: { width } } });
    });
    expect(liveWeek()).toBe(initial);
    expect(tree.root.findByType(ActivityPicture).props.periodKey).toBe(key);
  }
  await act(async () => header().props.collapse.onMeasure(190, 110));
  expect(header().props.listInset).toBe(190);
  expect(tree.root.findByType(ActivityHero).props).toBe(originalCard);
  assertSpacing();
  expect(liveWeek()).toBe(initial);
});

it('clears search in place and ignores results from the cleared query', async () => {
  const { HeaderIconButton } = require('@/components/AppHeader');
  const { TextInput } = require('@/components/Text');
  const { SearchStatus } = require('./ActivityFilterChips');
  let resolveSearch!: (rows: Transaction[]) => void;
  mockSearchTransactions.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveSearch = resolve;
      })
  );
  const tree = await render();
  const headerAction = (label: string) =>
    tree.root.findAllByType(HeaderIconButton).find((n) => n.props.label === label)!;
  act(() => headerAction('Search entries').props.onPress());
  act(() => tree.root.findByType(TextInput).props.onChangeText('coffee'));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
  });
  // One more than the list holds, so "there are more" is known rather than guessed.
  expect(mockSearchTransactions).toHaveBeenCalledWith('coffee', 51);
  act(() => headerAction('Clear search').props.onPress());
  expect(tree.root.findByType(TextInput).props.value).toBe('');
  expect(headerAction('Close search')).toBeDefined();
  await act(async () => {
    resolveSearch([{ id: 'stale' } as Transaction]);
  });
  expect(tree.root.findByType(SearchStatus).props.resultCount).toBe(0);
  expect(tree.root.findByType(SearchStatus).props.loading).toBe(false);
});

it('turns the list with the period: each period shown gives the page turn its own key', async () => {
  mockComparison.fail = false;
  mockTurnKeys.length = 0;
  const tree = await render();
  const keys = () => new Set(mockTurnKeys.filter(Boolean));
  expect(keys().size).toBe(1);
  const back = tree.root.findAll(
    (n) => n.props.accessibilityLabel === 'Previous week' && typeof n.props.onPress === 'function'
  )[0];
  await act(async () => {
    back.props.onPress();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(keys().size).toBe(2);
  expect([...keys()].every((key) => /^week:\d{4}-\d{2}-\d{2}$/.test(key))).toBe(true);
});

// The empty period's button opens Add the way the person chose, the form or the chat (openAdd has its own tests).
jest.mock('@/lib/openAdd', () => ({
  openAdd: jest.fn(async () => {}),
  openAddOfType: jest.fn(async () => {}),
}));
import { openAdd } from '@/lib/openAdd';

describe('Activity when the totals query fails', () => {
  it('opens Add the way the person chose from the empty period’s button', async () => {
    mockComparison.fail = false;
    const tree = await render();
    const add = tree.root.findAll(
      (n) => n.props.title === 'Add an entry' && typeof n.props.onPress === 'function'
    )[0];
    expect(add).toBeDefined();
    act(() => add.props.onPress());
    expect(openAdd).toHaveBeenCalledTimes(1);
  });

  it('leaves the skeleton and says the totals couldn’t load', async () => {
    mockComparison.fail = true;
    const shown = texts(await render());
    expect(shown).not.toContain('SKELETON');
    expect(shown).toContain('Couldn’t refresh the period comparison');
    expect(shown).toContain('Nothing logged this week');
  });

  it('shows no note when the totals load', async () => {
    mockComparison.fail = false;
    const shown = texts(await render());
    expect(shown).not.toContain('SKELETON');
    expect(shown).not.toContain('Couldn’t refresh the period comparison');
  });
});

describe('Activity period controls', () => {
  it('writes Week and Month in the same weight, picked or not, so switching never moves the word beside it', async () => {
    const { StyleSheet } = require('react-native');
    mockComparison.fail = false;
    const tree = await render();
    const weightOf = (label: string) =>
      StyleSheet.flatten(tree.root.findAllByType(Text).find((t) => t.props.children === label)!.props.style)
        .fontFamily;
    const week = weightOf('Week');
    expect(weightOf('Month')).toBe(week);
    const month = tree.root.find(
      (n) =>
        n.props.accessibilityRole === 'radio' &&
        typeof n.props.onPress === 'function' &&
        n.findAllByType(Text).some((t) => t.props.children === 'Month')
    );
    await act(async () => month.props.onPress());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(weightOf('Week')).toBe(week);
    expect(weightOf('Month')).toBe(week);
  });

  it('moves the mark when the other period scope is picked', async () => {
    const { StyleSheet } = require('react-native');
    const { theme } = require('@/constants/theme');
    mockComparison.fail = false;
    const tree = await render();
    const radio = (word: string) =>
      tree.root.find(
        (n) =>
          n.props.accessibilityRole === 'radio' &&
          typeof n.props.onPress === 'function' &&
          n.findAllByType(Text).some((t) => t.props.children === word)
      );
    const filled = () =>
      ['Week', 'Month'].filter((word) =>
        radio(word)
          .findAll((n) => typeof n.type === 'string')
          .some((n) => StyleSheet.flatten(n.props.style)?.backgroundColor === theme.colors.picked)
      );
    expect(filled()).toEqual(['Week']);
    await act(async () => radio('Month').props.onPress());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(filled()).toEqual(['Month']);
  });

  it('switches Week to Month from beside the period pill', async () => {
    mockComparison.fail = false;
    const tree = await render();
    expect(texts(tree)).toContain('This week');
    const month = tree.root.find(
      (n) =>
        n.props.accessibilityRole === 'radio' &&
        typeof n.props.onPress === 'function' &&
        n.findAllByType(Text).some((t) => t.props.children === 'Month')
    );
    await act(async () => month.props.onPress());
    // Let the month's load settle inside the test.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const radios = tree.root.findAll(
      (n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function'
    );
    // A pressable shows up once per layer it renders through; what matters is which labels are selected.
    const selected = new Set(
      radios
        .filter((n) => n.props.accessibilityState?.selected)
        .flatMap((n) => n.findAllByType(Text).map((t) => t.props.children))
    );
    // The type filter (All · Spent · …) is a radio group too; only the period switch is checked here.
    expect([...selected].filter((l) => l === 'Week' || l === 'Month')).toEqual(['Month']);
    expect(texts(tree)).toContain('Nothing logged this month');
  });

  it('dims the arrow to a period that has not started, even though a press eases opacity too', async () => {
    const { StyleSheet } = require('react-native');
    const { theme } = require('@/constants/theme');
    mockComparison.fail = false;
    const tree = await render();
    const next = tree.root.find(
      (n) =>
        n.props.accessibilityLabel === 'Next week' &&
        typeof n.props.onPressIn === 'function' &&
        typeof n.type !== 'string'
    );
    // Today is in the current week, so there is nothing after it: disabled and visibly so.
    expect(next.props.disabled).toBe(true);
    expect(StyleSheet.flatten(next.props.style).opacity).toBe(theme.opacity.limit);
  });
});

it('shows the month entries before its comparison finishes', async () => {
  mockComparison.fail = false;
  const tree = await render();
  let resolve!: () => void;
  mockComparison.wait = new Promise<void>((done) => {
    resolve = done;
  });
  const month = tree.root.find(
    (n) =>
      n.props.accessibilityRole === 'radio' &&
      typeof n.props.onPress === 'function' &&
      n.findAllByType(Text).some((t) => t.props.children === 'Month')
  );
  try {
    await act(async () => month.props.onPress());
    expect(texts(tree)).toContain('Nothing logged this month');
    expect(texts(tree)).not.toContain('Nothing logged this week');
    expect(texts(tree)).not.toContain('Updating…');
    await act(async () => {
      resolve();
      await mockComparison.wait;
    });
    expect(texts(tree)).toContain('Nothing logged this month');
    expect(texts(tree)).not.toContain('Updating…');
  } finally {
    resolve();
    mockComparison.wait = undefined;
  }
});

it('clears a type-only filter and returns to All', async () => {
  const tree = await render();
  const button = (label: string) =>
    tree.root.findAll(
      (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function'
    )[0];
  await act(async () => button('Show spent').props.onPress());
  expect(button('Show spent').props.accessibilityState.selected).toBe(true);
  await act(async () => button('Show all').props.onPress());
  expect(button('Show all').props.accessibilityState.selected).toBe(true);
  expect(
    tree.root.findAll((node) => node.props.accessibilityLabel === 'Clear all Activity filters')
  ).toHaveLength(0);
});

it('ignores legacy payment metadata in Activity filters', async () => {
  const { FilterModal } = require('./FilterModal');
  const { ActivityFilterChips } = require('./ActivityFilterChips');
  const tree = await render();
  act(() =>
    tree.root
      .findByType(FilterModal)
      .props.onApply({ type: 'all', categoryIds: [], accountIds: ['bank'], paymentMode: 'upi' })
  );
  expect(tree.root.findByType(ActivityFilterChips).props.accountIds).toEqual(['bank']);
  expect(tree.root.findByType(ActivityFilterChips).props.filterCount).toBe(1);
  expect(texts(tree).join(' ')).not.toContain('Payment method');
});

it('counts investment transfers separately from ordinary transfers in the filter sheet', async () => {
  const { FilterModal } = require('./FilterModal');
  const { toLocalIsoDate } = require('@/lib/date');
  mockComparison.fail = false;
  mockLedger.accounts = [
    ...mockLedger.accounts,
    { id: 'fund', name: 'Fund', type: 'savings', investment: { kind: 'mutual_fund' } },
    { id: 'cash', name: 'Cash', type: 'cash' },
  ] as Account[];
  const transfer = {
    type: 'transfer',
    accountId: 'bank',
    categoryId: null,
    amountMinor: 10_000,
    date: toLocalIsoDate(new Date()),
    note: '',
  };
  mockLedger.transactions = [
    { ...transfer, id: 'investment', toAccountId: 'fund' },
    { ...transfer, id: 'ordinary-1', toAccountId: 'cash' },
    { ...transfer, id: 'ordinary-2', toAccountId: 'cash' },
  ] as Transaction[];
  const tree = await render();
  const countFor = tree.root.findByType(FilterModal).props.countFor;
  const filter = { categoryIds: [], accountIds: [] };
  expect(countFor({ ...filter, type: 'invest' })).toBe(1);
  expect(countFor({ ...filter, type: 'transfer' })).toBe(2);
});

it('recovers from an empty filter result in one action without changing the period', async () => {
  mockComparison.fail = false;
  const { toLocalIsoDate } = require('@/lib/date');
  const { FilterModal } = require('./FilterModal');
  const { PrimaryButton } = require('@/components/PrimaryButton');
  mockLedger.transactions = [
    {
      id: 'expense',
      type: 'expense',
      accountId: 'bank',
      categoryId: null,
      amountMinor: 10000,
      date: toLocalIsoDate(new Date()),
      note: '',
    },
  ] as Transaction[];
  const tree = await render();
  expect(texts(tree)).toContain('This week');
  act(() =>
    tree.root.findByType(FilterModal).props.onApply({
      type: 'income',
      categoryIds: ['missing'],
      accountIds: ['missing'],
      expenseLabel: 'absent',
    })
  );
  const clear = tree.root.findAllByType(PrimaryButton).find((n) => n.props.title === 'Clear filters');
  expect(clear).toBeDefined();
  act(() => clear!.props.onPress());
  expect(tree.root.findByType(FilterModal).props.filter).toEqual({
    type: 'all',
    categoryIds: [],
    accountIds: [],
    expenseLabel: undefined,
  });
  expect(tree.root.findAllByType(PrimaryButton).some((n) => n.props.title === 'Clear filters')).toBe(false);
  expect(texts(tree)).toContain('This week');
});

it('opens the Insights sheet from the Spent tile', async () => {
  const { ModalSheet } = require('@/components/ModalSheet');
  const { ActivityHero } = require('./ActivityHero');
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, fontScale: 1, scale: 3 });
  const tree = await render();
  const insights = () =>
    tree.root
      .findAllByType(ModalSheet)
      .find((sheet: { props: { title?: string } }) => sheet.props.title === 'Insights')!;
  expect(insights().props.visible).toBe(false);
  // Several tiles, so it scrolls rather than grow past a short phone.
  expect(insights().props.scrollable).toBe(true);
  act(() => tree.root.findByType(ActivityHero).props.onInsights());
  expect(insights().props.visible).toBe(true);
  act(() => insights().props.onClose());
  expect(insights().props.visible).toBe(false);
  act(() => tree.unmount());
  dimensions.mockRestore();
});

it('keeps the period pill and the Week | Month switch on the 16 dp gutters, side by side or stacked at large text', async () => {
  const { StyleSheet } = require('react-native');
  // Nothing is pulled out past the gutter by a negative margin: the pill's and the switch's own edges are the edges.
  const pulledOut = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => {
      if (typeof n.type !== 'string') return false;
      const flat = StyleSheet.flatten(n.props.style);
      return !!flat && (flat.marginLeft === -10 || flat.marginRight === -10);
    }).length;
  const switchStyle = (tree: ReactTestRenderer) =>
    StyleSheet.flatten(
      // The Week | Month switch: the radio group holding "Week" (the entry types sit in a tray of their own).
      tree.root.findAll(
        (n) =>
          typeof n.type === 'string' &&
          n.props.accessibilityRole === 'radiogroup' &&
          !!StyleSheet.flatten(n.props.style)?.borderRadius &&
          n.findAll((m) => m.children.includes('Week')).length > 0
      )[0].props.style
    );
  const wide = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 412, height: 900, fontScale: 1, scale: 3 });
  const tree = await render();
  expect(pulledOut(tree)).toBe(0);
  expect(switchStyle(tree).alignSelf).toBeUndefined();
  act(() => tree.unmount());
  wide.mockReturnValue({ width: 412, height: 900, fontScale: 1.5, scale: 3 });
  const big = await render();
  expect(pulledOut(big)).toBe(0);
  // Stacked: the switch takes the full width under the pill, its two buttons sharing it.
  expect(switchStyle(big).alignSelf).toBe('stretch');
  // ...and the pill above it spans the width too, its arrows at the ends.
  const pillStyle = (tree: ReactTestRenderer) =>
    StyleSheet.flatten(
      tree.root.find(
        (n) =>
          typeof n.type === 'string' &&
          StyleSheet.flatten(n.props.style)?.overflow === 'hidden' &&
          StyleSheet.flatten(n.props.style)?.flexShrink === 1
      ).props.style
    );
  expect(pillStyle(big).alignSelf).toBe('stretch');
  act(() => big.unmount());
  wide.mockRestore();
});

describe('Activity search results', () => {
  const entry = (id: string, date: string): Transaction =>
    ({
      id,
      type: 'expense',
      accountId: 'bank',
      categoryId: null,
      amountMinor: 10000,
      date,
      note: '',
    }) as Transaction;

  async function searchFor(rows: Transaction[]) {
    const { HeaderIconButton } = require('@/components/AppHeader');
    const { TextInput } = require('@/components/Text');
    mockComparison.fail = false;
    mockSearchTransactions.mockResolvedValue(rows);
    const tree = await render();
    act(() =>
      tree.root
        .findAllByType(HeaderIconButton)
        .find((n) => n.props.label === 'Search entries')!
        .props.onPress()
    );
    act(() => tree.root.findByType(TextInput).props.onChangeText('coffee'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    return tree;
  }

  it('says how many entries matched', async () => {
    const tree = await searchFor([
      entry('a', '2026-03-04'),
      entry('b', '2026-03-03'),
      entry('c', '2026-03-03'),
    ]);
    expect(texts(tree)).toContain('3 matches');
    act(() => tree.unmount());
    const one = await searchFor([entry('a', '2026-03-04')]);
    expect(texts(one)).toContain('1 match');
  });

  it('shows the newest 50 and says there are more, when more matched', async () => {
    const { SearchStatus } = require('./ActivityFilterChips');
    const rows = Array.from({ length: 51 }, (_, i) => entry(`e${i}`, '2026-03-04'));
    const tree = await searchFor(rows);
    expect(tree.root.findByType(SearchStatus).props.resultCount).toBe(50);
    expect(texts(tree)).toContain('Newest 50 matches. Add a word to narrow it.');
  });

  it('offers the rest under a capped list, and says so when it cannot be read', async () => {
    const rows = Array.from({ length: 60 }, (_, i) => entry(`e${i}`, '2026-03-04'));
    const tree = await searchFor(rows.slice(0, 51));
    const more = () =>
      tree.root
        .findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')
        .find((n) => n.findAll((c) => c.props.children === 'Show 50 more').length > 0)!;
    mockSearchTransactions.mockRejectedValueOnce(new Error('db locked'));
    await act(async () => more().props.onPress());
    expect(texts(tree)).toContain('Couldn’t load more. Try again.');
    mockSearchTransactions.mockResolvedValue(rows);
    await act(async () => more().props.onPress());
    expect(texts(tree)).toContain('60 matches');
    expect(texts(tree)).not.toContain('Couldn’t load more. Try again.');
  });

  it('names the year of a result that is not from this year, since search spans the whole ledger', async () => {
    const { dayMonth, dayMonthYear } = require('@/lib/dateLabels');
    const year = new Date().getFullYear();
    // A day of this year that is never today or yesterday, which are headed by name instead of by date.
    const thisYear = `${year}-${new Date().getMonth() === 0 ? '06' : '01'}-05`;
    const tree = await searchFor([entry('now', thisYear), entry('old', `${year - 2}-03-04`)]);
    const shown = texts(tree);
    // Each result's day is named in its heading ("5 Jan · Monday"); a result from another year says the year.
    expect(shown.some((t) => t.startsWith(`${dayMonth(thisYear)} · `))).toBe(true);
    expect(shown.some((t) => t.startsWith(`${dayMonthYear(`${year - 2}-03-04`)} · `))).toBe(true);
  });
});

describe('Activity page states', () => {
  it('names a past period when it is empty, instead of calling it "this week"', async () => {
    mockComparison.fail = false;
    const tree = await render();
    expect(texts(tree)).toContain('Nothing logged this week');
    const back = tree.root.findAll(
      (n) => n.props.accessibilityLabel === 'Previous week' && typeof n.props.onPress === 'function'
    )[0];
    await act(async () => back.props.onPress());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const shown = texts(tree);
    expect(shown.some((t) => t.startsWith('Nothing logged in '))).toBe(true);
    expect(shown).not.toContain('Nothing logged this week');
  });

  it('never fades the days in: on Android a fading card shows its own shadow through it', async () => {
    const { toLocalIsoDate } = require('@/lib/date');
    mockComparison.fail = false;
    mockLedger.transactions = [
      {
        id: 'e1',
        type: 'expense',
        accountId: 'bank',
        categoryId: null,
        amountMinor: 10000,
        date: toLocalIsoDate(new Date()),
        note: '',
      },
    ] as Transaction[];
    const tree = await render();
    const { TimelineDay } = require('./TimelineDay');
    const day = tree.root.findByType(TimelineDay);
    // Neither the day, nor anything in it, nor anything the list wraps it in.
    expect(day.findAll((n) => n.props.entering != null)).toHaveLength(0);
    for (let node: typeof day | null = day; node; node = node.parent)
      expect(node.props.entering).toBeUndefined();
  });

  it('counts at the end of the list what the list shows, not what the spent figure is made of', async () => {
    const { ActivityListEnd } = require('./ActivityListEnd');
    const { ActivityFilterChips } = require('./ActivityFilterChips');
    mockComparison.fail = false;
    const date = require('@/lib/date').toLocalIsoDate(new Date());
    const entry = (id: string, type: string) => ({
      id,
      type,
      accountId: 'bank',
      amountMinor: 1000,
      date,
      note: '',
    });
    mockLedger.transactions = [
      entry('a', 'expense'),
      entry('b', 'expense'),
      entry('c', 'income'),
    ] as unknown as Transaction[];
    const tree = await render();
    expect(tree.root.findByType(ActivityListEnd).props.count).toBe(3);
    act(() => tree.root.findByType(ActivityFilterChips).props.onFilterType('income'));
    expect(tree.root.findByType(ActivityListEnd).props.count).toBe(1);
  });

  it('shows an expense label as a chip in the filter row, removable like the others', async () => {
    const { FilterModal } = require('./FilterModal');
    const { ActivityFilterChips } = require('./ActivityFilterChips');
    mockComparison.fail = false;
    const tree = await render();
    act(() =>
      tree.root
        .findByType(FilterModal)
        .props.onApply({ type: 'all', categoryIds: [], accountIds: [], expenseLabel: 'Lunch' })
    );
    expect(tree.root.findByType(ActivityFilterChips).props.expenseLabel).toBe('Lunch');
    expect(texts(tree)).toContain('Label: Lunch');
    const press = (label: string) =>
      tree.root
        .findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]
        .props.onPress();
    // It counts as a picked filter, so Clear all is offered with it.
    expect(
      tree.root.findAll((n) => n.props.accessibilityLabel === 'Clear all Activity filters')
    ).not.toHaveLength(0);
    act(() => press('Remove the Lunch label filter'));
    expect(tree.root.findByType(ActivityFilterChips).props.expenseLabel).toBeUndefined();
    expect(texts(tree).some((t) => t.startsWith('Label:'))).toBe(false);
  });
});

describe('Activity search and the back button', () => {
  it('closes search instead of leaving the tab, and lets back through when search is closed', async () => {
    const { HeaderIconButton } = require('@/components/AppHeader');
    const remove = jest.fn();
    const add = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    try {
      mockComparison.fail = false;
      const tree = await render();
      expect(add).not.toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
      const action = (label: string) =>
        tree.root.findAllByType(HeaderIconButton).find((n) => n.props.label === label);
      act(() => action('Search entries')!.props.onPress());
      const registered = add.mock.calls.filter(([name]) => name === 'hardwareBackPress');
      expect(registered.length).toBeGreaterThan(0);
      const handler = registered[registered.length - 1][1] as () => boolean;
      let handled = false;
      act(() => {
        handled = handler();
      });
      // Back was taken (it did not leave), and search is closed again.
      expect(handled).toBe(true);
      expect(action('Search entries')).toBeDefined();
      expect(action('Close search')).toBeUndefined();
      // The listener goes with the search it belonged to.
      expect(remove).toHaveBeenCalled();
    } finally {
      add.mockRestore();
    }
  });
});

describe('Activity opened on a month from a link', () => {
  const selectedScope = (tree: ReactTestRenderer) => [
    ...new Set(
      tree.root
        .findAll(
          (n) =>
            n.props.accessibilityRole === 'radio' &&
            n.props.accessibilityState?.selected &&
            typeof n.props.onPress === 'function'
        )
        .flatMap((n) => n.findAllByType(Text).map((t) => t.props.children))
        .filter((l) => l === 'Week' || l === 'Month')
    ),
  ];

  it('opens a past month on its own, with the filters clear', async () => {
    const { router } = require('expo-router');
    mockComparison.fail = false;
    const past = new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1);
    mockParams = { month: `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, '0')}` };
    const read = jest.requireMock('@/db/ledger').listTransactions;
    read.mockClear();
    const tree = await render();
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ fromDate: mockParams.month + '-01' }));
    expect(selectedScope(tree)).toEqual(['Month']);
    expect(texts(tree)).toContain(past.toLocaleDateString(undefined, { month: 'long' }));
    // The link is spent: it does not reopen that month the next time Activity is shown.
    expect(router.setParams).toHaveBeenCalledWith(expect.objectContaining({ month: undefined }));
  });

  it('ignores a month that is not real or not yet here, and stays on this week', async () => {
    const { router } = require('expo-router');
    mockComparison.fail = false;
    for (const month of ['2999-01', '2026-13', 'nonsense']) {
      router.setParams.mockClear();
      mockParams = { month };
      const tree = await render();
      expect(selectedScope(tree)).toEqual(['Week']);
      expect(texts(tree)).toContain('This week');
      expect(router.setParams).toHaveBeenCalledWith({ month: undefined });
      act(() => tree.unmount());
      mounted = null;
    }
  });
});

describe('Activity opened from Home', () => {
  const filterChip = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Remove Bank'));

  it('opens this week with nothing filtered, whatever was left from last time', async () => {
    const { router } = require('expo-router');
    mockComparison.fail = false;
    const past = new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1);
    mockParams = {
      account: 'bank',
      month: `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, '0')}`,
    };
    const tree = await render();
    expect(texts(tree)).toContain('Bank');
    expect(texts(tree)).not.toContain('This week');

    router.setParams.mockClear();
    mockParams = { view: 'week' };
    await act(async () => {
      tree.update(<TransactionsScreen />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(texts(tree)).toContain('This week');
    expect(texts(tree)).not.toContain('Bank');
    expect(filterChip(tree)).toHaveLength(0);
    // Spent, so the next visit keeps what is picked then.
    expect(router.setParams).toHaveBeenCalledWith({ view: undefined });
  });

  it('keeps an Add button, which steps aside while searching', async () => {
    const { openAddOfType } = require('@/lib/openAdd');
    const { HeaderIconButton } = require('@/components/AppHeader');
    mockComparison.fail = false;
    const tree = await render();
    const add = () =>
      tree.root.findAll(
        (n) => n.props.accessibilityLabel === 'Add expense' && typeof n.props.onPress === 'function'
      );
    expect(add().length).toBeGreaterThan(0);
    act(() => add()[0].props.onPress());
    expect(openAddOfType).toHaveBeenCalledWith('expense');
    const search = tree.root.findAllByType(HeaderIconButton).find((n) => n.props.label === 'Search entries')!;
    act(() => search.props.onPress());
    expect(add()).toHaveLength(0);
  });
});

it('does not redraw the screen once its period has landed', async () => {
  // Nothing on a settled screen changes with time alone: a late timer redrawing it would cost a frame for nothing.
  mockComparison.fail = false;
  const { toLocalIsoDate } = require('@/lib/date');
  mockLedger.transactions = [
    {
      id: 'tea',
      type: 'expense',
      accountId: 'bank',
      categoryId: null,
      amountMinor: 2900,
      date: toLocalIsoDate(new Date()),
      note: 'Tea',
    },
  ] as Transaction[];
  let commits = 0;
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <Profiler id="activity" onRender={() => commits++}>
        <TransactionsScreen />
      </Profiler>
    );
  });
  mounted = tree;
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(texts(tree)).toContain('Tea');
  const settled = commits;
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
  });
  expect(commits).toBe(settled);
});

describe('Activity period and day views', () => {
  const setup = async () => {
    mockComparison.fail = false;
    const past = new Date(new Date().getFullYear(), new Date().getMonth() - 2, 1);
    const ym = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, '0')}`;
    mockParams = { month: ym };
    mockLedger.categories = [
      { id: 'food', name: 'Food', kind: 'expense', parentId: null, isSystem: false, isSensitive: false },
    ] as Category[];
    mockLedger.accounts = [{ id: 'bank', name: 'Bank', type: 'bank', currency: 'INR' }] as Account[];
    const entry = (id: string, day: string, note: string) =>
      ({
        id,
        type: 'expense',
        accountId: 'bank',
        toAccountId: null,
        categoryId: 'food',
        amountMinor: 10000,
        date: `${ym}-${day}`,
        note,
      }) as Transaction;
    mockLedger.transactions = [entry('a', '05', 'Early chai'), entry('b', '10', 'Late dinner')];
    return { tree: await render(), ym };
  };
  const dayButton = (tree: ReactTestRenderer, day: number) =>
    tree.root.find(
      (n) =>
        n.props.accessibilityRole === 'button' &&
        typeof n.props.onPress === 'function' &&
        new RegExp(`^\\w+ ${day} \\w+, `).test(String(n.props.accessibilityLabel ?? ''))
    );

  const toggleCalendar = async (tree: ReactTestRenderer, label: string) => {
    const button = tree.root.find((n) => n.props.accessibilityLabel === label && n.props.onPress);
    await act(async () => button.props.onPress());
  };

  it('opens on the full period and narrows the list when a calendar day is picked', async () => {
    const { tree } = await setup();
    expect(texts(tree)).toContain('Late dinner');
    expect(texts(tree)).toContain('Early chai');
    await toggleCalendar(tree, 'Choose a day');
    await act(async () => dayButton(tree, 5).props.onPress());
    expect(texts(tree).join(' ')).toContain('Early chai');
    expect(texts(tree).join(' ')).not.toContain('Late dinner');
  });

  it('returns to all days when the active date is tapped again', async () => {
    const { tree } = await setup();
    await toggleCalendar(tree, 'Choose a day');
    await act(async () => dayButton(tree, 5).props.onPress());
    expect(texts(tree)).not.toContain('Late dinner');
    await toggleCalendar(
      tree,
      texts(tree).find((label) => label.startsWith('Change day'))!
    );
    await act(async () => dayButton(tree, 5).props.onPress());
    expect(texts(tree)).toContain('Late dinner');
  });

  it('shows the whole period from the day bar', async () => {
    const { tree } = await setup();
    await toggleCalendar(tree, 'Choose a day');
    await act(async () => dayButton(tree, 5).props.onPress());
    expect(texts(tree)).not.toContain('Hide calendar');
    const changeDay = texts(tree).find((label) => label.startsWith('Change day'));
    expect(changeDay).toBeDefined();
    await toggleCalendar(tree, changeDay!);
    await toggleCalendar(tree, 'Hide calendar');
    expect(texts(tree)).not.toContain('Late dinner');
    const showAll = tree.root.find((n) =>
      /^Show all entries for /.test(String(n.props.accessibilityLabel ?? ''))
    );
    await act(async () => showAll.props.onPress());
    expect(texts(tree).join(' ')).toContain('Late dinner');
    expect(texts(tree).join(' ')).toContain('Early chai');
  });
});

describe('Activity: two swipes, two jobs', () => {
  const latestDrags = () => mockDragCalls.slice(-2);

  it('the week block swipe steps to last week, and its list follows; the day is not what moved', async () => {
    mockComparison.fail = false;
    const tree = await render();
    expect(texts(tree)).toContain('Nothing logged this week');
    expect(mockPagerArgs.canBack).toBe(true);
    await act(async () => mockPagerArgs.onStep?.(-1));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const shown = texts(tree);
    expect(shown).not.toContain('Nothing logged this week');
    expect(shown.some((t) => t.startsWith('Nothing logged in '))).toBe(true);
    act(() => tree.unmount());
  });

  // Use a Wednesday and a Sunday so this covers both cases regardless of the host clock.
  afterEach(() => {
    jest.useRealTimers();
  });
  it('keeps a day swipe inside the week even when today is its first day', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 13, 12), advanceTimers: true });
    mockComparison.fail = false;
    const tree = await render();
    const { ActivityPicture } = require('./ActivityPicture');
    await act(async () => tree.root.findByType(ActivityPicture).props.onSelect('2026-12-13'));
    const [, list] = latestDrags();
    expect(list.canBack).toBe(false);
    expect(list.canForward).toBe(false);
    await act(async () => list.onStep(-1));
    expect(tree.root.findByType(ActivityPicture).props.selected).toBe('2026-12-13');
    act(() => tree.unmount());
  });

  it('clears the selected day when the same date belongs to the new month view', async () => {
    mockComparison.fail = false;
    const tree = await render();
    const { ActivityPicture } = require('./ActivityPicture');
    const { ActivityPeriodBar } = require('./ActivityPeriodBar');
    const picture = () => tree.root.findByType(ActivityPicture).props;
    const today = picture().today;
    await act(async () => picture().onSelect(today));
    expect(picture().selected).toBe(today);
    await act(async () => tree.root.findByType(ActivityPeriodBar).props.onScope('month'));
    const hero = tree.root.findByType(require('./ActivityHero').ActivityHero);
    expect(hero.props.viewScope).toBe('month');
    expect(hero.props.selectedDateLabel).toBeUndefined();
    act(() => tree.unmount());
  });

  it('the entries swipe steps one day and leaves the week as it is', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 16, 12), advanceTimers: true });
    const { toLocalIsoDate, addDaysToIsoDate } = require('@/lib/date');
    const { weekdayDayMonth } = require('@/lib/dateLabels');
    mockComparison.fail = false;
    const today = toLocalIsoDate(new Date());
    const tree = await render();
    const { ActivityPicture } = require('./ActivityPicture');
    await act(async () => tree.root.findByType(ActivityPicture).props.onSelect(today));
    expect(texts(tree)).toContain(weekdayDayMonth(today));
    const [, list] = latestDrags();
    // The first drag is the period pill's; this one is the entries': it steps days, and only back from today.
    expect(list.canForward).toBe(false);
    await act(async () => list.onStep(-1));
    const shown = texts(tree);
    expect(shown).toContain(weekdayDayMonth(addDaysToIsoDate(today, -1)));
    expect(shown).not.toContain(weekdayDayMonth(today));
    // Still the same week: the hero says "this week", the week did not step.
    expect(shown).toContain('Nothing logged this week');
    act(() => tree.unmount());
  });
});

it('selects entries on the list and gives them back when done or on the phone’s back button', async () => {
  const { SelectionBar } = require('./SelectionBar');
  const backs: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, run) => {
    backs.push(run);
    return { remove: () => void backs.splice(backs.indexOf(run), 1) };
  });
  mockLedger.categories = [{ id: 'food', name: 'Food', kind: 'expense', parentId: null } as Category];
  const { toLocalIsoDate } = require('@/lib/date');
  mockLedger.transactions = ['a', 'b'].map(
    (id) =>
      ({
        id,
        type: 'expense',
        accountId: 'bank',
        categoryId: 'food',
        amountMinor: 100,
        date: toLocalIsoDate(new Date()),
        note: id,
        createdAt: '',
      }) as Transaction
  );
  const tree = await render();
  const press = (label: string) =>
    act(async () => tree.root.find((n) => n.props.label === label && !!n.props.onPress).props.onPress());
  await press('Select entries');
  const lines = () =>
    tree.root.findAll(
      (n) => n.props.accessibilityRole === 'checkbox' && typeof n.props.onPress === 'function',
      {
        deep: false,
      }
    );
  // Two of one category stack on the plain list; each has its own tick here.
  expect(lines()).toHaveLength(2);
  await act(async () => lines()[0].props.onPress());
  expect(lines()[0].props.accessibilityState).toEqual({ checked: true });
  expect(tree.root.findByType(SelectionBar).props.selected.map((t: Transaction) => t.id)).toEqual(['a']);
  const room = () =>
    tree.root.findAll((n) => n.props.contentContainerStyle?.paddingBottom != null)[0].props
      .contentContainerStyle.paddingBottom;
  const usual = room();
  act(() => tree.root.findByType(SelectionBar).props.onHeight(116));
  expect(room()).toBe(usual + 52);
  act(() => void backs.at(-1)!({} as Parameters<(typeof backs)[number]>[0]));
  expect(tree.root.findAllByType(SelectionBar)).toHaveLength(0);
  await press('Select entries');
  expect(tree.root.findByType(SelectionBar).props.selected).toEqual([]);
  await press('Done selecting');
  expect(lines()).toHaveLength(0);
});
