import { applyScheme, getScheme } from '@/theme/scheme';
/**
 * Reports assembled: three lenses (the block and its categories, Breakdown, History), the
 * Income switch, and a custom range carried to the category page. Charts draw once measured (tests give a width).
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text, ScrollView } from 'react-native';
jest.setTimeout(30000);
// Only the clock's date is faked, so the month under test is October 2026 whenever this runs.
beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 9, 20, 12),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'queueMicrotask',
      'performance',
      'hrtime',
    ],
  });
});
afterAll(() => {
  jest.useRealTimers();
});
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/AppHeader', () => ({ HeaderUserButton: () => null, HeaderIconButton: () => null }));
const mockSearch = { current: {} as Record<string, string> };
let mockReportsFocus: () => void;
jest.mock('expo-router', () => ({
  router: { setParams: jest.fn(), push: jest.fn(), navigate: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockSearch.current,
  useFocusEffect: (cb: () => void) => {
    mockReportsFocus = cb;
    require('react').useEffect(cb, [cb]);
  },
}));
// Sheets render their content only while open; the real one needs the keyboard controller's native module.
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({
    visible,
    title,
    subtitle,
    onClose,
    children,
    footer,
  }: {
    visible: boolean;
    title?: string;
    subtitle?: string;
    onClose: () => void;
    children: unknown;
    footer?: unknown;
  }) =>
    visible
      ? require('react').createElement(
          require('react').Fragment,
          null,
          require('react').createElement(require('react-native').Text, null, title),
          require('react').createElement(require('react-native').Text, null, subtitle),
          require('react').createElement(require('react-native').Pressable, {
            accessibilityLabel: 'Close',
            onPress: onClose,
          }),
          children,
          footer
        )
      : null,
}));
// The entry sheet has its own tests; here it only says which entry it was opened for.
jest.mock('@/features/transactions/TransactionDetailModal', () => ({
  TransactionDetailModal: ({ tx }: { tx: { note: string } | null }) =>
    tx
      ? require('react').createElement(require('react-native').Text, null, `Entry details: ${tx.note}`)
      : null,
}));
jest.mock('@/db/budgets', () => ({ listBudgetsForMonth: async () => [] }));
jest.mock('@/db/tidyUp', () => ({
  findStartingBalances: async () => [{ categoryName: 'Previous' }],
}));
// Count-up and bar-fill animations would keep ticking past the test's end.
jest.mock('@/components/CountUpAmount', () => ({ CountUpAmount: () => null }));
jest.mock('@/components/GrowFill', () => ({ GrowFill: () => null }));
// Bars and lines show their settled value: the faked clock never advances, so a running Animated never ends.
const mockDaily = jest.fn(async (..._args: unknown[]) => [
  { date: '2026-10-02', totalMinor: 100000 },
  { date: '2026-10-05', totalMinor: 620000 },
  { date: '2026-10-06', totalMinor: 90000 },
  { date: '2026-10-12', totalMinor: 150000 },
  // Dated after "today" (Oct 20): in the total, but not a day spent so far.
  { date: '2026-10-28', totalMinor: 50000 },
]);
const mockHide = { current: false };
jest.mock('@/theme/PrivacyContext', () => ({
  ...jest.requireActual('@/theme/PrivacyContext'),
  usePrivacy: () => ({ hideAmounts: mockHide.current }),
}));
const mockAccounts = jest.fn(async (..._args: unknown[]) => [
  {
    accountId: 'acc1',
    name: 'Everyday account',
    type: 'bank',
    totalMinor: 1800000,
    topCategories: [cat('rent', 'Rent', 1800000)],
  },
  {
    accountId: 'acc2',
    name: 'Credit card',
    type: 'credit_card',
    totalMinor: 620000,
    topCategories: [cat('food', 'Food', 620000)],
  },
]);
const mockSubs = jest.fn(async (..._args: unknown[]) => [] as ReturnType<typeof cat>[]);
const cat = (categoryId: string, name: string, totalMinor: number) => ({
  categoryId,
  name,
  color: '#8FCBFF',
  totalMinor,
  hasSubcategories: false,
  isSensitive: false,
});
const mockCashFlow = jest.fn(async (..._args: unknown[]) =>
  ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'].map((label, i) => ({
    label,
    incomeMinor: 8000000,
    expenseMinor: i === 6 ? 2500000 : 5000000,
  }))
);
const mockTracks = jest.fn(async (..._args: unknown[]) => [
  {
    categoryId: 'food',
    name: 'Food',
    color: '#8FE8C8',
    totalsMinor: [400000, 420000, 410000, 430000, 400000, 410000, 620000],
  },
]);
const summary = (breakdown: ReturnType<typeof cat>[], income: ReturnType<typeof cat>[] = []) => ({
  incomeMinor: income.reduce((s, c) => s + c.totalMinor, 0),
  expenseMinor: breakdown.reduce((s, c) => s + c.totalMinor, 0),
  netMinor: 0,
  savingsContributionMinor: 0,
  categoryBreakdown: breakdown,
  incomeBreakdown: income,
});
// A period with money in and nothing spent.
const mockIncomeOnly = { current: false };
jest.mock('@/db/reports', () => ({
  ...jest.requireActual('@/db/reports'),
  getRangeComparison: jest.fn(async () => ({
    period: 'month',
    current: summary(
      mockIncomeOnly.current ? [] : [cat('rent', 'Rent', 1800000), cat('food', 'Food', 620000)],
      [cat('prev', 'Previous', 9200000), cat('salary', 'Salary', 7500000)]
    ),
    previous: summary([cat('rent', 'Rent', 1800000), cat('food', 'Food', 410000)]),
    incomeChangePct: null,
    expenseChangePct: null,
  })),
  getNetWorthTrend: async () =>
    ['Jul', 'Aug', 'Sep'].map((label, i) => ({ label, netWorthMinor: 10000000 + i * 500000 })),
  getMonthlyCashFlow: (...args: unknown[]) => mockCashFlow(...args),
  getCategoryMonthlyTotals: (...args: unknown[]) => mockTracks(...args),
  getDailyExpenseTotals: (...args: unknown[]) => mockDaily(...args),
  getSubcategoryBreakdown: (...args: unknown[]) => mockSubs(...args),
  getAccountBreakdown: (...args: unknown[]) => mockAccounts(...args),
  getReportsMonthInputs: async () => ({ everydaySpentMinor: 10049, stillDueMinor: 5000 }),
}));
const entry = (id: string, date: string, amountMinor: number, note: string) => ({
  id,
  type: 'expense',
  amountMinor,
  date,
  note,
  accountId: 'acc1',
  categoryId: 'food',
});
const mockListTransactions = jest.fn(async () => [entry('t1', '2026-10-05', 620000, 'Groceries')]);
jest.mock('@/db/ledger', () => ({
  listTransactions: (...args: unknown[]) => mockListTransactions(...(args as [])),
  listCategories: async () => [
    {
      id: 'rent',
      name: 'Rent',
      kind: 'expense',
      parentId: null,
      icon: 'home',
      color: '#8FCBFF',
      archived: false,
      sortOrder: 0,
      isSensitive: false,
      isSystem: false,
    },
    {
      id: 'food',
      name: 'Food',
      kind: 'expense',
      parentId: null,
      icon: 'coffee',
      color: '#8FCBFF',
      archived: false,
      sortOrder: 1,
      isSensitive: false,
      isSystem: false,
    },
  ],
  listAccounts: async () => [],
}));
import ReportsScreen from '../../../app/reports';
import { ExpenseLabelsReport } from './ExpenseLabelsReport';
import { getRangeComparison } from '@/db/reports';
import { emitTransactionsChanged } from '@/lib/dataEvents';
// Date is frozen but animation timers are real. Unmount every screen before restoring the clock,
// otherwise unfinished animations can keep scheduling frames against a future start time.
const mountedScreens = new Set<ReactTestRenderer>();
afterEach(() => {
  act(() => {
    for (const screen of mountedScreens) screen.unmount();
  });
  mountedScreens.clear();
});
async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ReportsScreen />);
    mountedScreens.add(tree);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}
it('keeps the report scroll view mounted during a same-period refresh and refresh failure', async () => {
  const tree = await render();
  // Let every load the mount starts finish first, so none can land after the refresh and hide its failure.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
  const scroll = tree.root.findAllByType(ScrollView).find((node) => node.props.testID === 'reports-content');
  expect(scroll).toBeDefined();
  let rejectRefresh!: (error: Error) => void;
  jest.mocked(getRangeComparison).mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectRefresh = reject;
      })
  );
  await act(async () => {
    mockReportsFocus();
  });
  expect(tree.root.findAllByType(ScrollView).find((node) => node.props.testID === 'reports-content')).toBe(
    scroll
  );
  await act(async () => {
    rejectRefresh(new Error('refresh interrupted'));
  });
  // The failure is shown a few promise hops later; give a slow runner time for them.
  for (let i = 0; i < 20 && !texts(tree).includes('Couldn’t refresh your report'); i++)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  expect(tree.root.findAllByType(ScrollView).find((node) => node.props.testID === 'reports-content')).toBe(
    scroll
  );
  expect(texts(tree)).toContain('Couldn’t refresh your report');
  act(() => tree.unmount());
});
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
it('reloads the open report when maintenance changes the ledger', async () => {
  const tree = await render();
  const read = jest.mocked(getRangeComparison);
  const calls = read.mock.calls.length;
  await act(async () => emitTransactionsChanged());
  expect(read).toHaveBeenCalledTimes(calls + 1);
  act(() => tree.unmount());
  mountedScreens.delete(tree);
  await act(async () => emitTransactionsChanged());
  expect(read).toHaveBeenCalledTimes(calls + 1);
});
// The first innermost pressable showing exactly this text (the page lists the same name in several sections, and the
// earlier one is the section the test means).
const pressText = async (tree: ReactTestRenderer, label: string) => {
  const matches = tree.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      n.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === label)
  );
  const node = matches.find((n) => !matches.some((m) => m !== n && n.findAll((x) => x === m).length > 0))!;
  await act(async () => {
    node.props.onPress();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};
// A tapped day's entries are read a moment after the finger settles.
const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
};
it('keeps the selected Cash flow chart during a same-period refresh', async () => {
  const tree = await render();
  await pressText(tree, 'History');
  await pressText(tree, 'Cash flow');
  const { CashFlowCard } = require('./CashFlowCard');
  expect(tree.root.findAllByType(CashFlowCard)).toHaveLength(1);
  const rows = await mockCashFlow();
  let finish!: (rows: Awaited<ReturnType<typeof mockCashFlow>>) => void;
  mockCashFlow.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  const scroll = tree.root.findAllByType(ScrollView).find((node) => node.props.testID === 'reports-content');
  try {
    await act(async () => scroll!.props.refreshControl.props.onRefresh());
    expect(finish).toBeDefined();
    expect(tree.root.findAllByType(CashFlowCard)).toHaveLength(1);
  } finally {
    await act(async () => finish?.(rows));
  }
  expect(tree.root.findAllByType(CashFlowCard)).toHaveLength(1);
});
it('keeps cached trends visible and retries when their refresh fails', async () => {
  const tree = await render();
  await pressText(tree, 'History');
  await pressText(tree, 'Cash flow');
  const { CashFlowCard } = require('./CashFlowCard');
  const scroll = tree.root.findAllByType(ScrollView).find((node) => node.props.testID === 'reports-content');
  mockCashFlow.mockRejectedValueOnce(new Error('Could not read cash flow'));
  await act(async () => scroll!.props.refreshControl.props.onRefresh());
  expect(tree.root.findAllByType(CashFlowCard)).toHaveLength(1);
  const retry = tree.root.find(
    (node) => node.props.title === 'Retry trends' && typeof node.props.onPress === 'function'
  );
  await act(async () => retry.props.onPress());
  expect(tree.root.findAll((node) => node.props.title === 'Retry trends')).toHaveLength(0);
  expect(tree.root.findAllByType(CashFlowCard)).toHaveLength(1);
});

/** Month / Year / Custom sit in the header's tray. */
/** Breakdown's own menu: by category, by account, or the labels. */
const showBy = async (tree: ReactTestRenderer, choice: 'Category' | 'Account' | 'Labels') => {
  const menu = tree.root.find(
    (n) =>
      typeof n.props.onPress === 'function' &&
      /^By (category|account)\. Change$/.test(n.props.accessibilityLabel ?? '')
  );
  await act(async () => menu.props.onPress());
  await pressText(tree, choice);
};
const pickPeriodType = async (tree: ReactTestRenderer, label: string) => {
  await act(async () => byLabel(tree, 'Choose period type').props.onPress());
  await pressText(tree, label);
};
const lastPush = () => (require('expo-router').router.push as jest.Mock).mock.calls.at(-1)[0];
// The story cards and chart draw once they have a width; the renderer never lays anything out.
const layOut = async (tree: ReactTestRenderer) => {
  await act(async () => {
    tree.root
      .findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')
      .forEach((n) => n.props.onLayout({ nativeEvent: { layout: { width: 320, height: 200 } } }));
  });
};
/** A category's tile in Overview's block. */
const openTile = async (tree: ReactTestRenderer, label: string) => {
  await act(async () => {
    byLabel(tree, `${label}. Open category`).props.onPress();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};
const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.find((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label);
// Loads React Native's lazily-required components once, with a generous budget.
beforeAll(async () => {
  await render();
}, 180000);
describe('Reports screen', () => {
  beforeEach(() => {
    mockDaily.mockClear();
    mockSubs.mockClear();
    mockListTransactions.mockClear();
    mockAccounts.mockClear();
    (require('expo-router').router.push as jest.Mock).mockClear();
    (require('expo-router').router.navigate as jest.Mock).mockClear();
  });
  it.each([
    [320, 1],
    [390, 1.5],
    [390, 1],
  ] as const)(
    'keeps every tile and account within reach at width %i and font scale %s',
    async (width, fontScale) => {
      const dimensions = jest
        .spyOn(require('react-native'), 'useWindowDimensions')
        .mockReturnValue({ width, height: 800, scale: 2, fontScale });
      try {
        const tree = await render();
        expect(texts(tree)).toEqual(expect.arrayContaining(['Overview', 'History', 'Breakdown']));
        expect(byLabel(tree, 'Food, ₹6,200. Open category')).toBeTruthy();
        await pressText(tree, 'Breakdown');
        await showBy(tree, 'Account');
        expect(texts(tree)).toContain('Everyday account');
      } finally {
        dimensions.mockRestore();
      }
    }
  );
  it.each(['light', 'dark'] as const)(
    'opens a category in its block, then its page, in %s mode',
    async (mode) => {
      const prior = getScheme();
      try {
        applyScheme(mode);
        const tree = await render();
        await openTile(tree, 'Food, ₹6,200');
        expect(tree.root.findAllByProps({ testID: 'category-panel' }).length).toBeGreaterThan(0);
        expect(mockListTransactions).toHaveBeenLastCalledWith({
          currency: 'INR',
          categoryId: 'food',
          includeSubcategories: true,
          spendingOnly: true,
          fromDate: '2026-10-01',
          toDate: '2026-10-31',
        });
        expect(texts(tree)).toEqual(expect.arrayContaining(['26% of spending', 'Groceries']));
        await pressText(tree, 'Open Food ›');
        expect(lastPush()).toBe('/category/food?g=month&o=0');
        await act(async () => byLabel(tree, 'Close Food').props.onPress());
        await settle();
        await settle();
        expect(tree.root.findAllByProps({ testID: 'category-panel' })).toHaveLength(0);
        await pressText(tree, 'History');
        expect(texts(tree).filter((t) => t === 'Cash flow')).toHaveLength(1);
        await pressText(tree, 'Cash flow');
        expect(texts(tree)).toContain('Kept in a usual month');
      } finally {
        applyScheme(prior);
      }
    }
  );
  it('leaves only a tapped day’s entries, and opens an entry in place', async () => {
    mockListTransactions.mockResolvedValueOnce([
      entry('t1', '2026-10-05', 500000, 'Groceries'),
      entry('t2', '2026-10-02', 120000, 'Dinner'),
    ]);
    const tree = await render();
    await openTile(tree, 'Food, ₹6,200');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Groceries', 'Dinner']));
    const bar = tree.root.find(
      (n) => typeof n.props.onPress === 'function' && /5 Oct, ₹5,000$/.test(n.props.accessibilityLabel ?? '')
    );
    await act(async () => bar.props.onPress());
    expect(texts(tree)).toContain('Groceries');
    expect(texts(tree)).not.toContain('Dinner');
    await pressText(tree, 'Show every day');
    expect(texts(tree)).toContain('Dinner');
    await pressText(tree, 'Dinner');
    await settle();
    expect(texts(tree).some((t) => t.startsWith('19% of Food in '))).toBe(true);
    await pressText(tree, 'Edit and more');
    expect(texts(tree)).toContain('Entry details: Dinner');
  });
  it('closes the open category with the header’s Back and the phone’s, before leaving Reports', async () => {
    const { BackHandler } = require('react-native');
    const remove = jest.fn();
    const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    try {
      const tree = await render();
      await openTile(tree, 'Food, ₹6,200');
      const pressed = listen.mock.calls.at(-1)![1] as () => boolean;
      await act(async () => {
        expect(pressed()).toBe(true);
      });
      expect(remove).toHaveBeenCalled();
      await openTile(tree, 'Food, ₹6,200');
      await act(async () => byLabel(tree, 'Back').props.onPress());
      await settle();
      await settle();
      expect(tree.root.findAllByProps({ testID: 'category-panel' })).toHaveLength(0);
      expect(require('expo-router').router.back).not.toHaveBeenCalled();
      await act(async () => byLabel(tree, 'Back').props.onPress());
      expect(require('expo-router').router.back).toHaveBeenCalledTimes(1);
    } finally {
      listen.mockRestore();
    }
  });
  it.each(['light', 'dark'] as const)(
    'switches reports at the top without animating long scrolls in %s mode',
    async (mode) => {
      const prior = getScheme();
      const reduce = mode === 'dark';
      const motion = jest
        .spyOn(require('@/hooks/useReduceMotion'), 'useReduceMotion')
        .mockReturnValue(reduce);
      try {
        applyScheme(mode);
        const tree = await render();
        const scroll = tree.root.findAllByType(ScrollView).find((n) => n.props.testID === 'reports-content')!;
        const scrollTo = jest.fn();
        scroll.instance.scrollTo = scrollTo;
        await pressText(tree, 'Breakdown');
        expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
        scrollTo.mockClear();
        await showBy(tree, 'Account');
        expect(scrollTo).not.toHaveBeenCalled();
        await pressText(tree, 'History');
        expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
        expect(tree.root.findAllByProps({ testID: 'reports-cats' })).toHaveLength(0);
        await pressText(tree, 'Overview');
        // A category opens from the top of the page, without a long glide under reduced motion.
        await openTile(tree, 'Rent, ₹18,000');
        expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: !reduce });
        // Closing it goes back to where the page was.
        await act(async () => scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 40 } } }));
        await act(async () => byLabel(tree, 'Close Rent').props.onPress());
        expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: !reduce });
      } finally {
        motion.mockRestore();
        applyScheme(prior);
      }
    }
  );
  it.each(['light', 'dark'] as const)('keeps chart choices across tabs in %s mode', async (mode) => {
    const before = getScheme();
    try {
      applyScheme(mode);
      const tree = await render();
      await pressText(tree, 'History');
      await pressText(tree, 'Cash flow');
      await pressText(tree, 'Breakdown');
      await pressText(tree, 'History');
      expect(texts(tree)).toContain('Kept in a usual month');
    } finally {
      applyScheme(before);
    }
  });
  it('projects the exact spend through today without rounding the daily average first', async () => {
    jest.mocked(getRangeComparison).mockResolvedValueOnce({
      period: 'month',
      current: summary([cat('food', 'Food', 10049)]),
      previous: summary([]),
      incomeChangePct: null,
      expenseChangePct: null,
    });
    mockDaily.mockResolvedValueOnce([{ date: '2026-10-03', totalMinor: 10049 }]);
    const tree = await render();
    await pressText(tree, 'History');
    // Spent so far, plus the everyday rate over the 11 days left, plus what is still due.
    expect(tree.root.findByType(require('./TrendChart').TrendChart).props.projectedMinor).toBe(
      Math.round(10049 + (10049 / 20) * 11 + 5000)
    );
  });
  it('reveals the grouped categories even when the list was collapsed', async () => {
    const read = jest.mocked(getRangeComparison);
    read.mockResolvedValueOnce({
      period: 'month',
      current: summary(Array.from({ length: 11 }, (_, i) => cat('item' + i, 'Item ' + i, (12 - i) * 1000))),
      previous: summary([]),
      incomeChangePct: null,
      expenseChangePct: null,
    });
    const tree = await render();
    // Eight tiles by name; the smallest three share the ninth.
    await act(async () => byLabel(tree, '3 more, ₹90. Open breakdown').props.onPress());
    expect(texts(tree)).toContain('Item 10');
    const scroll = tree.root.findAllByType(ScrollView).find((n) => n.props.testID === 'reports-content')!;
    read.mockResolvedValueOnce(await read.mock.results.at(-1)!.value);
    await act(async () => scroll.props.refreshControl.props.onRefresh());
    expect(texts(tree)).toContain('Item 10');
    expect(byLabel(tree, 'Show less, categories')).toBeTruthy();
  });
  it('hides the previous report while stepping periods and ignores an older response', async () => {
    const tree = await render();
    await pressText(tree, 'Breakdown');
    expect(texts(tree)).toContain('Food');
    const read = require('@/db/reports').getRangeComparison as jest.Mock;
    const cmp = await read.mock.results.at(-1)!.value;
    let finish!: (value: typeof cmp) => void;
    read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    expect(texts(tree)).not.toContain('Food');
    read.mockResolvedValueOnce({ ...cmp, current: summary([cat('latest', 'Latest period', 12345)]) });
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    expect(texts(tree)).toContain('Latest period');
    await act(async () => finish({ ...cmp, current: summary([cat('older', 'Outdated response', 77777)]) }));
    expect(texts(tree)).toContain('Latest period');
    expect(texts(tree)).not.toContain('Outdated response');
  });
  it('keeps navigation available when a period has no entries', async () => {
    const tree = await render();
    const read = require('@/db/reports').getRangeComparison as jest.Mock;
    const cmp = await read.mock.results.at(-1)!.value;
    read.mockResolvedValueOnce({ ...cmp, current: summary([]) });
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    expect(byLabel(tree, 'Next period').props.disabled).toBe(false);
    await act(async () => byLabel(tree, 'Next period').props.onPress());
    expect(byLabel(tree, 'Next period').props.disabled).toBe(true);
  });
  it('sets a month in progress against the same days of the month before', async () => {
    const tree = await render();
    expect(getRangeComparison).toHaveBeenLastCalledWith(
      { start: '2026-10-01', end: '2026-10-31' },
      { start: '2026-09-01', end: '2026-09-20' },
      'month'
    );
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        'Spent so far',
        'Income',
        'Bills due',
        'Left of income',
        '₹1,42,750',
        'What changed',
        '₹2,100 more',
      ])
    );
    expect(texts(tree).some((t) => /^against 1 Sept? to 20 Sept?$/.test(t))).toBe(true);
  });
  it('returns from a past month in one tap and disables forward navigation at the current month', async () => {
    const tree = await render();
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    await act(async () => byLabel(tree, 'Return to this month').props.onPress());
    expect(byLabel(tree, 'Next period').props.disabled).toBe(true);
  });
  it('reports account-query failures and recovers through retry', async () => {
    const tree = await render();
    mockAccounts.mockRejectedValueOnce(new Error('Account read interrupted'));
    await pressText(tree, 'Breakdown');
    await showBy(tree, 'Account');
    expect(texts(tree)).toContain('Some report details couldn’t load');
    await pressText(tree, 'Retry details');
    expect(texts(tree)).not.toContain('Some report details couldn’t load');
    expect(texts(tree)).toContain('Everyday account');
  });
  it('shows cash flow directly when history contains income and no spending', async () => {
    const rows = await mockCashFlow();
    mockCashFlow.mockResolvedValueOnce(rows.map((row) => ({ ...row, expenseMinor: 0 })));
    mockHide.current = true;
    try {
      const tree = await render();
      await pressText(tree, 'History');
      await layOut(tree);
      expect(texts(tree)).toContain('Kept in a usual month');
      expect(tree.root.findAllByType(require('./TrendChart').TrendChart)).toHaveLength(0);
    } finally {
      mockHide.current = false;
    }
  });
  it('splits spending into everyday and bills, each everyday bar against the largest', async () => {
    const tree = await render();
    const Fill = require('@/components/GrowFill').GrowFill;
    await pressText(tree, 'Breakdown');
    const bars = tree.root
      .findAllByType(Fill)
      .filter((n) => n.props.animKey.startsWith('reports:'))
      .map((n) => n.props.pct as number);
    expect(bars[0]).toBe(100);
    expect(bars.every((pct) => pct > 0 && pct <= 100)).toBe(true);
    expect(texts(tree)).toEqual(expect.arrayContaining(['Everyday', 'Bills']));
  });
  it('keeps the header outside report scrolling', async () => {
    const tree = await render();
    const scroll = tree.root.findAllByType(ScrollView).find((n) => n.props.testID === 'reports-content')!;
    expect(scroll.props.stickyHeaderIndices).toBeUndefined();
    expect(scroll.findAllByType(Text).map((n) => n.props.children)).not.toContain('Reports');
    expect(texts(tree)).not.toContain('Highlights');
  });
  it('Trends asks for the in-and-out and category tracks with savings left out while hidden', async () => {
    mockHide.current = true;
    const accountRead = jest
      .spyOn(require('@/db/ledger'), 'listAccounts')
      .mockResolvedValue([{ id: 'private', type: 'savings' }]);
    try {
      const tree = await render();
      await pressText(tree, 'History');
      await layOut(tree);
      expect(mockCashFlow).toHaveBeenLastCalledWith(7, expect.any(Date), true);
      expect(texts(tree)).not.toContain('Net worth');
      expect(mockTracks).toHaveBeenLastCalledWith(7, expect.any(Date), true);
    } finally {
      accountRead.mockRestore();
      mockHide.current = false;
    }
  });
  it('a category row picks itself and links to its own page, on the same period', async () => {
    const tree = await render();
    expect(texts(tree)).not.toContain('Open Food ›');
    await pressText(tree, 'Breakdown');
    await act(async () => byLabel(tree, 'Food. Open breakdown').props.onPress());
    expect(texts(tree)).toContain('Open Food ›');
    await pressText(tree, 'Open Food ›');
    expect(lastPush()).toBe('/category/food?g=month&o=0');
  });
  it('shows a custom range and carries it to the category page', async () => {
    const tree = await render();
    await pickPeriodType(tree, 'Custom');
    expect(texts(tree)).toContain('Pick a range');
    await pressText(tree, 'Last 30 days');
    const show = texts(tree).find((t) => t.startsWith('Show '))!;
    await pressText(tree, show);
    expect(texts(tree)).not.toContain('Pick a range');
    await pressText(tree, 'Breakdown');
    await act(async () => byLabel(tree, 'Food. Open breakdown').props.onPress());
    await pressText(tree, 'Open Food ›');
    expect(lastPush()).toMatch(/^\/category\/food\?g=custom&from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/);
  });
  it('opens on a week from a report link', async () => {
    mockSearch.current = { from: '2026-09-20', to: '2026-09-26' };
    try {
      const tree = await render();
      await pressText(tree, 'Breakdown');
      await act(async () => byLabel(tree, 'Food. Open breakdown').props.onPress());
      await pressText(tree, 'Open Food ›');
      expect(lastPush()).toBe('/category/food?g=custom&from=2026-09-20&to=2026-09-26');
    } finally {
      mockSearch.current = {};
    }
  });
  it.each(['yesterday', '2026-02-29', '2026-02-31', '2026-00-01'])(
    'ignores a malformed range link (%s)',
    async (from) => {
      mockSearch.current = { from, to: '2026-09-26' };
      try {
        const tree = await render();
        await pressText(tree, 'Breakdown');
        await act(async () => byLabel(tree, 'Food. Open breakdown').props.onPress());
        await pressText(tree, 'Open Food ›');
        expect(lastPush()).toBe('/category/food?g=month&o=0');
      } finally {
        mockSearch.current = {};
      }
    }
  );
  describe('By account', () => {
    it('groups where it went by account; an account opens its top categories and Activity on the month', async () => {
      const tree = await render();
      await pressText(tree, 'Breakdown');
      expect(byLabel(tree, 'By category. Change')).toBeTruthy();
      await showBy(tree, 'Account');
      expect(mockAccounts).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-31' }, 'expense', false);
      expect(texts(tree)).toEqual(expect.arrayContaining(['Everyday account', 'Credit card']));
      await pressText(tree, 'Credit card');
      expect(texts(tree)).toEqual(expect.arrayContaining(['Top categories', 'Food', 'Open Credit card ›']));
      expect(texts(tree)).not.toContain('See its biggest spends →');
      await pressText(tree, 'Open Credit card ›');
      expect(require('expo-router').router.navigate).toHaveBeenCalledWith(
        '/transactions?account=acc2&month=2026-10'
      );
    });
    it('shows the full refund and the excess when spending floors at zero', async () => {
      const reports = jest.requireMock('@/db/reports');
      const comparison = await reports.getRangeComparison();
      reports.getRangeComparison.mockResolvedValueOnce({
        ...comparison,
        current: {
          ...comparison.current,
          expenseMinor: 0,
          excessRefundMinor: 50000,
          categoryBreakdown: [cat('food', 'Food', 100000)],
        },
      });
      const tree = await render();
      await pressText(tree, 'Breakdown');
      expect(texts(tree).join(' ')).toMatch(/1,500 net refunds.*exceeded spending by .*500/);
    });
    it('accounts for net refunds omitted from positive account rows', async () => {
      const accounts = await mockAccounts();
      mockAccounts.mockResolvedValueOnce([{ ...accounts[0], totalMinor: 2620000 }]);
      const tree = await render();
      await pressText(tree, 'Breakdown');
      await showBy(tree, 'Account');
      expect(texts(tree).join(' ')).toMatch(/26,200.*2,000 net refunds from other accounts/);
    });
    it('goes back to categories, and the income side groups by account too', async () => {
      const tree = await render();
      await pressText(tree, 'Breakdown');
      await showBy(tree, 'Account');
      await pressText(tree, 'Income');
      expect(mockAccounts).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-31' }, 'income', false);
      await showBy(tree, 'Category');
      expect(texts(tree)).toContain('Salary');
      expect(texts(tree).some((t) => t.startsWith('Where it came from'))).toBe(true);
    });
    it('has no Activity link outside a single month', async () => {
      const tree = await render();
      await pickPeriodType(tree, 'Year');
      await pressText(tree, 'Breakdown');
      await showBy(tree, 'Account');
      await pressText(tree, 'Credit card');
      expect(texts(tree)).toContain('Top categories');
      expect(texts(tree)).not.toContain('Open Credit card ›');
    });
  });
  describe('a period with income but no spending', () => {
    afterEach(() => {
      mockIncomeOnly.current = false;
    });
    it('says there is no spending, not no income, on the Spending side', async () => {
      mockIncomeOnly.current = true;
      const tree = await render();
      await pressText(tree, 'Breakdown');
      expect(texts(tree).some((t) => t.startsWith('No spending in '))).toBe(true);
    });
    it('still says what came in on the Overview', async () => {
      mockIncomeOnly.current = true;
      const tree = await render();
      expect(texts(tree)).toEqual(
        expect.arrayContaining(['Nothing spent in this period', 'Income', '₹1,67,000'])
      );
    });
  });
  it('opens the expense labels from the same menu, and only for spending', async () => {
    const tree = await render();
    await pressText(tree, 'Breakdown');
    const labels = () => tree.root.findByType(ExpenseLabelsReport).props.visible;
    expect(labels()).toBe(false);
    await showBy(tree, 'Labels');
    expect(labels()).toBe(true);
    await pressText(tree, 'Income');
    await act(async () => byLabel(tree, 'By category. Change').props.onPress());
    expect(texts(tree)).not.toContain('Labels');
  });
  it('gives each History chart its own figures', async () => {
    const tree = await render();
    await pressText(tree, 'History');
    expect(texts(tree).some((t) => t.startsWith('Kept in a usual month'))).toBe(false);
    await pressText(tree, 'Net worth');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Net worth now', '₹1,10,000', 'End of Jul']));
    await pressText(tree, 'Cash flow');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Kept in a usual month', '₹30,000', 'Oct so far']));
  });
  describe('with savings & investment amounts hidden', () => {
    afterEach(() => {
      mockHide.current = false;
    });
    it('leaves a hidden category out of the block, its total and the bar above it', async () => {
      const reports = jest.requireMock('@/db/reports');
      const comparison = await reports.getRangeComparison();
      const sip = { ...cat('sip', 'Investments', 1000000), isSensitive: true };
      reports.getRangeComparison.mockResolvedValueOnce({
        ...comparison,
        current: {
          ...comparison.current,
          expenseMinor: 3420000,
          categoryBreakdown: [...comparison.current.categoryBreakdown, sip],
        },
      });
      mockHide.current = true;
      const tree = await render();
      expect(texts(tree)).toContain('₹24,200');
      expect(texts(tree).filter((t) => /Investments|10,000|34,200/.test(t))).toEqual([]);
    });
    it('asks for the accounts without the sensitive categories', async () => {
      mockHide.current = true;
      const tree = await render();
      await pressText(tree, 'Breakdown');
      await showBy(tree, 'Account');
      expect(mockAccounts).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-31' }, 'expense', true);
    });
  });
});

describe('what Reports reads and redraws', () => {
  it('reads a category’s entries only once it is opened, and again when the ledger changes', async () => {
    const tree = await render();
    await settle();
    mockListTransactions.mockClear();
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    await settle();
    expect(mockListTransactions).not.toHaveBeenCalled();
    await openTile(tree, 'Food, ₹6,200');
    expect(mockListTransactions).toHaveBeenCalledTimes(1);
    await act(async () => emitTransactionsChanged());
    await settle();
    expect(mockListTransactions).toHaveBeenCalledTimes(2);
    act(() => tree.unmount());
  });
});
