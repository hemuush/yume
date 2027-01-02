import { forecastMinor } from '@/lib/pace';
import { SpendingCalendar } from './SpendingCalendar';
import { ReportInsights } from './ReportInsights';
import { applyScheme, getScheme } from '@/theme/scheme';
/**
 * Reports assembled: three lenses (Days heatmap + story cards, Categories, Trends), the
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
jest.mock('@/components/AppHeader', () => ({ HeaderIconButton: () => null }));
const mockSearch = { current: {} as Record<string, string> };
let mockReportsFocus: () => void;
// Presses follow each other faster than a real double tap would be told apart.
jest.mock('@/lib/pushOnce', () => ({
  pushOnce: (href: string) => require('expo-router').router.push(href),
}));
jest.mock('expo-router', () => ({
  router: { setParams: jest.fn(), push: jest.fn(), navigate: jest.fn() },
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
const mockPace = jest.fn(async (..._args: unknown[]) => ({
  everydaySpentMinor: 0,
  dueRestOfMonthMinor: 0,
}));
const mockHide = { current: false };
jest.mock('@/theme/PrivacyContext', () => ({
  ...jest.requireActual('@/theme/PrivacyContext'),
  usePrivacy: () => ({ hideAmounts: mockHide.current }),
}));
const bigEntry = (id: string, date: string, amountMinor: number, note: string, categoryId: string) => ({
  id,
  date,
  amountMinor,
  note,
  categoryId,
});
const mockLargest = jest.fn(async (..._args: unknown[]) => [
  bigEntry('b1', '2026-10-05', 620000, 'Weekly groceries', 'food'),
  bigEntry('b2', '2026-10-01', 1800000, '', 'rent'),
  bigEntry('b3', '2026-10-12', 150000, 'New shoes', 'food'),
]);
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
  getLargestExpenses: (...args: unknown[]) => mockLargest(...args),
  getAccountBreakdown: (...args: unknown[]) => mockAccounts(...args),
  getMonthPaceInputs: (...args: unknown[]) => mockPace(...args),
}));
const mockListTransactions = jest.fn(async () => [
  {
    id: 't1',
    type: 'expense',
    amountMinor: 620000,
    date: '2026-10-05',
    note: 'Groceries',
    categoryId: 'food',
  },
]);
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
  if (!node) throw new Error('nothing to press: ' + label);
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
    (node) => node.props.title === 'Retry' && typeof node.props.onPress === 'function'
  );
  await act(async () => retry.props.onPress());
  expect(tree.root.findAll((node) => node.props.title === 'Retry')).toHaveLength(0);
  expect(tree.root.findAllByType(CashFlowCard)).toHaveLength(1);
});

/** Month / Year / Custom sit behind the title row's pill. */
const typeButton = (tree: ReactTestRenderer) =>
  tree.root.find(
    (n) =>
      typeof n.props.onPress === 'function' &&
      String(n.props.accessibilityLabel ?? '').startsWith('Period type:')
  );
const pickPeriodType = async (tree: ReactTestRenderer, label: string) => {
  await act(async () => typeButton(tree).props.onPress());
  await pressText(tree, label === 'Custom' ? 'Custom range' : label);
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
    mockLargest.mockClear();
    mockAccounts.mockClear();
    (require('expo-router').router.push as jest.Mock).mockClear();
    (require('expo-router').router.navigate as jest.Mock).mockClear();
  });
  it.each([
    [320, 1],
    [390, 1.5],
    [390, 1],
  ] as const)('keeps the flow accessible at width %i and font scale %s', async (width, fontScale) => {
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width, height: 800, scale: 2, fontScale });
    try {
      const tree = await render();
      const compare = byLabel(tree, 'Compare spending');
      const flatten = require('react-native').StyleSheet.flatten;
      // Drawn 36 tall, as every small pill; the rest of the touch target lies around it.
      expect(flatten(compare.props.style).minHeight + 2 * compare.props.hitSlop).toBeGreaterThanOrEqual(44);
      expect(texts(tree)).toEqual(expect.arrayContaining(['Overview', 'History', 'Breakdown']));
      await pressText(tree, 'Money flow');
      expect(texts(tree)).toContain('Food');
      // A branch is a row that grows with its text: never a fixed height, never under a touch target.
      const nodes = tree.root.findAll(
        (n) =>
          typeof n.props.onPress === 'function' &&
          n.props.accessibilityState?.selected !== undefined &&
          /, ₹/.test(n.props.accessibilityLabel ?? '')
      );
      expect(nodes.length).toBeGreaterThan(0);
      for (const node of nodes) {
        expect(flatten(node.props.style).minHeight).toBeGreaterThanOrEqual(48);
        expect(flatten(node.props.style).height).toBeUndefined();
      }
      await pressText(tree, 'Breakdown');
      await pressText(tree, 'Accounts');
      expect(texts(tree)).toContain('Everyday account');
    } finally {
      dimensions.mockRestore();
    }
  });
  it.each(['light', 'dark'] as const)(
    'selects a flow category and opens its transactions in %s mode',
    async (mode) => {
      const prior = getScheme();
      try {
        applyScheme(mode);
        const tree = await render();
        await pressText(tree, 'Money flow');
        const branch = () =>
          tree.root.find(
            (n) =>
              n.props.accessibilityLabel?.startsWith?.('Food, ') &&
              typeof n.props.onPress === 'function' &&
              n.props.accessibilityState?.selected !== undefined
          );
        await act(async () => branch().props.onPress());
        expect(branch().props.accessibilityState.selected).toBe(true);
        await pressText(tree, 'View entries');
        expect(lastPush()).toBe('/category/food?g=month&o=0');
        await pressText(tree, 'Breakdown');
        await pressText(tree, 'Accounts');
        expect(texts(tree)).toContain('Everyday account');
        await pressText(tree, 'History');
        expect(texts(tree).filter((t) => t === 'Cash flow')).toHaveLength(1);
        await pressText(tree, 'Cash flow');
        expect(texts(tree)).not.toContain('Everyday account');
        expect(texts(tree)).toContain('Money in and out');
      } finally {
        applyScheme(prior);
      }
    }
  );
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
        await act(async () => byLabel(tree, 'Explore income').props.onPress());
        expect(texts(tree)).toContain('Where it came from');
        expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
        scrollTo.mockClear();
        await pressText(tree, 'Accounts');
        expect(scrollTo).not.toHaveBeenCalled();
        await pressText(tree, 'History');
        expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: false });
        expect(tree.root.findAllByProps({ testID: 'reports-cats' })).toHaveLength(0);
        await pressText(tree, 'Overview');
        await act(async () => byLabel(tree, 'Explore spending').props.onPress());
        expect(texts(tree)).toContain('Where it went');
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
      await pressText(tree, 'Money flow');
      await pressText(tree, 'History');
      await pressText(tree, 'Cash flow');
      await pressText(tree, 'Overview');
      expect(texts(tree)).toContain('View entries');
      await pressText(tree, 'Breakdown');
      await pressText(tree, 'History');
      expect(texts(tree)).toContain('Money in and out');
      await pressText(tree, 'Overview');
      await pressText(tree, 'Calendar');
      await pickPeriodType(tree, 'Year');
      expect(texts(tree)).toContain('Running total');
      expect(texts(tree)).not.toContain('Calendar');
    } finally {
      applyScheme(before);
    }
  });
  it('projects the month the way Home does', async () => {
    jest.mocked(getRangeComparison).mockResolvedValueOnce({
      period: 'month',
      current: summary([cat('food', 'Food', 10049)]),
      previous: summary([]),
      incomeChangePct: null,
      expenseChangePct: null,
    });
    mockPace.mockResolvedValue({ everydaySpentMinor: 100000, dueRestOfMonthMinor: 500000 });
    const tree = await render();
    await pressText(tree, 'History');
    expect(tree.root.findByType(require('./TrendChart').TrendChart).props.projectedMinor).toBe(
      forecastMinor(Math.round(10049 + (100000 / 20) * 11 + 500000), 10049)
    );
  });
  it('reveals the grouped categories even when the list was collapsed', async () => {
    const read = jest.mocked(getRangeComparison);
    read.mockResolvedValueOnce({
      period: 'month',
      current: summary(Array.from({ length: 8 }, (_, i) => cat('item' + i, 'Item ' + i, (9 - i) * 1000))),
      previous: summary([]),
      incomeChangePct: null,
      expenseChangePct: null,
    });
    const tree = await render();
    expect(texts(tree)).not.toContain('Item 7');
    await pressText(tree, 'Money flow');
    await pressText(tree, 'More categories');
    await pressText(tree, 'View categories');
    expect(texts(tree)).toContain('Item 7');
    const scroll = tree.root.findAllByType(ScrollView).find((n) => n.props.testID === 'reports-content')!;
    read.mockResolvedValueOnce(await read.mock.results.at(-1)!.value);
    await act(async () => scroll.props.refreshControl.props.onRefresh());
    expect(texts(tree)).toContain('Item 7');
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
  it('compares spending on demand and closes the comparison on period change', async () => {
    const tree = await render();
    const compare = () => byLabel(tree, 'Compare spending');
    expect(compare().props.accessibilityState.expanded).toBe(false);
    await act(async () => compare().props.onPress());
    expect(compare().props.accessibilityState.expanded).toBe(true);
    expect(texts(tree)).toContain('Both count the same number of days.');
    await act(async () => byLabel(tree, 'Close').props.onPress());
    expect(compare().props.accessibilityState.expanded).toBe(false);
    await act(async () => compare().props.onPress());
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    expect(compare().props.accessibilityState.expanded).toBe(false);
  });
  it('returns from a past month in one tap and disables forward navigation at the current month', async () => {
    const tree = await render();
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    await act(async () => byLabel(tree, 'Return to this month').props.onPress());
    expect(byLabel(tree, 'Next period').props.disabled).toBe(true);
  });
  it('says why the first load failed and builds the report on Retry', async () => {
    jest.mocked(getRangeComparison).mockRejectedValueOnce(new Error('Could not read the ledger'));
    const tree = await render();
    expect(texts(tree)).toEqual(
      expect.arrayContaining(['Couldn’t load your data', 'Could not read the ledger'])
    );
    // The period can still be changed from here.
    expect(typeButton(tree)).toBeDefined();
    await pressText(tree, 'Retry');
    expect(texts(tree)).not.toContain('Couldn’t load your data');
  });
  it('opens the dates again when Custom is tapped on a custom range', async () => {
    const { RangeSheet } = require('./RangeSheet');
    const tree = await render();
    const sheet = () => tree.root.findAllByType(RangeSheet)[0];
    await pickPeriodType(tree, 'Custom');
    await act(async () => sheet().props.onApply({ start: '2026-10-01', end: '2026-10-10' }));
    await pickPeriodType(tree, 'Custom');
    expect(sheet().props.visible).toBe(true);
    expect(sheet().props.initial).toMatchObject({ start: '2026-10-01', end: '2026-10-10' });
  });
  it('reports account-query failures and recovers through retry', async () => {
    const tree = await render();
    mockAccounts.mockRejectedValueOnce(new Error('Account read interrupted'));
    await pressText(tree, 'Breakdown');
    await pressText(tree, 'Accounts');
    expect(texts(tree)).toContain('Some report details couldn’t load');
    await pressText(tree, 'Retry');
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
      expect(texts(tree)).toContain('Money in and out');
      expect(tree.root.findAllByType(require('./TrendChart').TrendChart)).toHaveLength(0);
    } finally {
      mockHide.current = false;
    }
  });
  it('scales category bars to their share of all spending', async () => {
    const tree = await render();
    const Fill = require('@/components/GrowFill').GrowFill;
    await act(async () => byLabel(tree, 'Compare spending').props.onPress());
    const fills = tree.root.findAllByType(Fill);
    const coverage = fills.find((n) => n.props.animKey.startsWith('coverage:'));
    expect(coverage?.props.pct).toBeCloseTo((2420000 / 16700000) * 100);
    await pressText(tree, 'Breakdown');
    const { StyleSheet } = require('react-native');
    // One divided line over the rows: each part grows by its money, so its width is its share.
    const parts = tree.root
      .findByType(require('./CategoryBar').CategoryBar)
      .findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.flexGrow > 0)
      .map((n) => StyleSheet.flatten(n.props.style).flexGrow as number);
    expect(parts).toEqual([1800000, 620000]);
    // And each row says that share.
    expect(texts(tree)).toEqual(expect.arrayContaining(['74%', '26%']));
  });
  it('shows the insight rows, and keeps the header outside report scrolling', async () => {
    const tree = await render();
    const scroll = tree.root.findAllByType(ScrollView).find((n) => n.props.testID === 'reports-content')!;
    expect(scroll.props.stickyHeaderIndices).toBeUndefined();
    expect(scroll.findAllByType(Text).map((n) => n.props.children)).not.toContain('Reports');
    expect(texts(tree)).toContain('Highlights');
    // The heaviest day is not told twice: it is on the heatmap and under Biggest spends.
    expect(texts(tree)).not.toContain('Heaviest day');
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
  it('reads only the linked period when opened from a report link', async () => {
    const { getRangeComparison } = require('@/db/reports');
    getRangeComparison.mockClear();
    mockSearch.current = { from: '2026-09-20', to: '2026-09-26' };
    try {
      await render();
      expect(getRangeComparison).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(getRangeComparison.mock.calls[0])).toContain('2026-09-20');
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
  describe('Biggest spends', () => {
    it('omits a misleading share when purchases exceed net spending after refunds', async () => {
      mockLargest.mockResolvedValueOnce(
        [1, 2, 3].map((i) => bigEntry(String(i), '2026-10-05', 9990000, 'Refunded purchase', 'food'))
      );
      const tree = await render();
      expect(texts(tree)).toContain('Refunded purchase');
      expect(texts(tree).join(' ')).not.toMatch(/of spending/);
    });
    it('previews three purchases and expands the remaining largest entries', async () => {
      const original = mockLargest.getMockImplementation()!;
      mockLargest.mockImplementation(async () =>
        Array.from({ length: 5 }, (_, i) =>
          bigEntry(`extra${i}`, '2026-10-05', 50000 - i * 1000, `Purchase ${i}`, 'food')
        )
      );
      let tree!: ReactTestRenderer;
      try {
        tree = await render();
        expect(texts(tree)).toContain('Purchase 2');
        // 1,470 of the 24,200 spent.
        expect(texts(tree)).toContain('6%');
        expect(texts(tree).join(' ')).toMatch(/of spending so far/);
        expect(texts(tree)).not.toContain('Purchase 4');
        await act(async () => byLabel(tree, 'See all 5 biggest spends').props.onPress());
        expect(texts(tree)).toContain('Purchase 4');
        await act(async () => byLabel(tree, 'Show less, biggest spends').props.onPress());
        expect(texts(tree)).not.toContain('Purchase 4');
      } finally {
        if (tree) act(() => tree.unmount());
        mockLargest.mockImplementation(original);
      }
    });

    it('lists the period’s largest single expenses, up to today, and opens one’s day', async () => {
      const tree = await render();
      expect(mockLargest).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-20' }, 5, false);
      const shown = texts(tree);
      expect(shown).toEqual(expect.arrayContaining(['Biggest spends', 'Top 3', 'Weekly groceries', 'Rent']));
      await act(async () => {
        const spend = byLabel(tree, 'Weekly groceries, Mon, 5 Oct. Show this day');
        expect(spend.props.accessibilityValue.text).toMatch(/^₹/);
        spend.props.onPress();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      await settle();
      expect(mockListTransactions).toHaveBeenCalledWith({
        fromDate: '2026-10-05',
        toDate: '2026-10-05',
        currency: 'INR',
      });
      expect(texts(tree)).toContain('1 entry');
    });
    it('is left out when there are fewer than three entries', async () => {
      const original = mockLargest.getMockImplementation()!;
      mockLargest.mockImplementation(async () => [bigEntry('b1', '2026-10-05', 620000, 'Groceries', 'food')]);
      try {
        expect(texts(await render())).not.toContain('Biggest spends');
      } finally {
        mockLargest.mockImplementation(original);
      }
    });
    it('is not shown for a year, which has no days to open', async () => {
      const tree = await render();
      await pickPeriodType(tree, 'Year');
      expect(texts(tree)).not.toContain('Biggest spends');
      expect(texts(tree)).not.toContain('Weekday rhythm');
    });
  });
  describe('By account', () => {
    it('groups where it went by account; an account opens its top categories and Activity on the month', async () => {
      const tree = await render();
      await pressText(tree, 'Breakdown');
      expect(texts(tree)).toContain('Categories');
      await pressText(tree, 'Accounts');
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
      await pressText(tree, 'Accounts');
      expect(texts(tree).join(' ')).toMatch(/26,200.*2,000 net refunds from other accounts/);
    });
    it('goes back to categories, and the income side groups by account too', async () => {
      const tree = await render();
      await pressText(tree, 'Breakdown');
      await pressText(tree, 'Accounts');
      await pressText(tree, 'Income');
      expect(mockAccounts).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-31' }, 'income', false);
      await pressText(tree, 'Categories');
      expect(texts(tree)).toEqual(expect.arrayContaining(['Where it came from', 'Salary']));
    });
    it('has no Activity link outside a single month', async () => {
      const tree = await render();
      await pickPeriodType(tree, 'Year');
      await pressText(tree, 'Breakdown');
      await pressText(tree, 'Accounts');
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
  });
  describe('with savings & investment amounts hidden', () => {
    afterEach(() => {
      mockHide.current = false;
    });
    it('asks for the biggest spends and the accounts without the sensitive categories', async () => {
      mockHide.current = true;
      const tree = await render();
      expect(mockLargest).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-20' }, 5, true);
      await pressText(tree, 'Breakdown');
      await pressText(tree, 'Accounts');
      expect(mockAccounts).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-31' }, 'expense', true);
    });
  });
});

describe('what Reports reads and redraws', () => {
  it('reads the biggest spends once when the period changes, after its own data has landed', async () => {
    const tree = await render();
    await settle();
    mockLargest.mockClear();
    await act(async () => byLabel(tree, 'Previous period').props.onPress());
    await settle();
    await settle();
    // It used to be read as soon as the period changed, and again when the period's days landed.
    expect(mockLargest).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });
});

it('keeps the top category out of the insight list and expands the remaining reads', async () => {
  const cards = ['leader', 'mover', 'fixed', 'pattern-weekends'].map((key) => ({
    key,
    kicker: key,
    big: key + ' value',
    detail: '',
    tone: 'sky' as const,
  }));
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ReportInsights title="Worth a look" cards={cards} onAction={jest.fn()} />);
    mountedScreens.add(tree);
  });
  expect(texts(tree)).not.toContain('leader value');
  expect(texts(tree)).not.toContain('pattern-weekends value');
  await pressText(tree, 'See all 3 insights');
  expect(texts(tree)).toContain('pattern-weekends value');
  await pressText(tree, 'Show less');
  expect(texts(tree)).not.toContain('pattern-weekends value');
});

it.each(['light', 'dark'] as const)(
  'opens a spending day, skips future dates and restores the flow in %s mode',
  async (mode) => {
    const before = getScheme();
    try {
      await act(async () => {
        applyScheme(mode);
      });
      const tree = await render();
      const toggle = async (label: string) => act(async () => byLabel(tree, label).props.onPress());
      await pressText(tree, 'Money flow');
      // The flow's own Food, not What changed's row above it.
      const flowFood = tree.root.find(
        (n) => typeof n.props.onPress === 'function' && /^Food, ₹[\d,]+$/.test(n.props.accessibilityLabel)
      );
      await act(async () => flowFood.props.onPress());
      await pressText(tree, 'Calendar');
      expect(texts(tree)).toContain('Highest spending day');
      const day = (n: string) => tree.root.findByProps({ testID: 'spending-day-2026-10-' + n });
      expect(day('21').props.disabled).toBe(true);
      expect(day('05').props.disabled).toBe(false);
      await pressText(tree, 'Money flow');
      expect(
        tree.root.find(
          (n) =>
            n.props.accessibilityLabel?.startsWith?.('Food, ') &&
            typeof n.props.onPress === 'function' &&
            n.props.accessibilityState?.selected === true
        )
      ).toBeTruthy();
      await pressText(tree, 'Calendar');
      await toggle('Previous period');
      expect(tree.root.findByProps({ testID: 'spending-day-2026-09-30' }).props.disabled).toBe(false);
      expect(tree.root.findAllByProps({ testID: 'spending-day-2026-09-31' })).toHaveLength(0);
      await toggle('Next period');
      await act(async () => day('05').props.onPress());
      expect(day('05').props.accessibilityState.selected).toBe(true);
      expect(mockListTransactions).toHaveBeenCalledWith({
        fromDate: '2026-10-05',
        toDate: '2026-10-05',
        currency: 'INR',
      });
      expect(texts(tree)).toContain('1 entry');
    } finally {
      await act(async () => {
        applyScheme(before);
      });
    }
  }
);

it.each(['light', 'dark'] as const)(
  'keeps calendar dates stable during refresh and handles leap day, refunds and six weeks in %s',
  async (mode) => {
    const prior = getScheme();
    const motion = jest.spyOn(require('@/hooks/useReduceMotion'), 'useReduceMotion').mockReturnValue(true);
    const open = jest.fn();
    const feb = { start: '2024-02-01', end: '2024-02-29' };
    const props = { range: feb, today: '2024-03-31', selected: null, onOpen: open };
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        applyScheme(mode);
        tree = create(<SpendingCalendar {...props} />);
        mountedScreens.add(tree);
      });
      const day = (iso: string) => tree.root.findByProps({ testID: 'spending-day-' + iso });
      const leap = day(feb.end);
      expect(leap.props.accessibilityLabel).not.toContain('net spending');
      await act(async () =>
        tree.update(
          <SpendingCalendar
            {...props}
            points={[
              { date: feb.start, totalMinor: -20000 },
              { date: feb.end, totalMinor: 10000 },
            ]}
          />
        )
      );
      expect(day(feb.end)).toBe(leap);
      expect(day(feb.start).props.accessibilityLabel).toContain('net refund');
      expect(texts(tree)).toContain('Highest spending day');
      await act(async () => day(feb.end).props.onPress());
      expect(open).toHaveBeenLastCalledWith(feb.end);
      await act(async () =>
        tree.update(
          <SpendingCalendar {...props} range={{ start: '2024-03-01', end: '2024-03-31' }} points={[]} />
        )
      );
      expect(tree.root.findAllByProps({ testID: 'spending-day-2024-02-29' })).toHaveLength(0);
      await act(async () => day('2024-03-31').props.onPress());
      expect(open).toHaveBeenLastCalledWith('2024-03-31');
    } finally {
      motion.mockRestore();
      await act(async () => {
        applyScheme(prior);
      });
    }
  }
);
it('opens refund dates even when all spending was refunded', async () => {
  const read = jest.mocked(getRangeComparison);
  read.mockResolvedValueOnce({
    period: 'month',
    current: summary([cat('food', 'Food', 10000), cat('return', 'Return', -10000)]),
    previous: summary([]),
    incomeChangePct: null,
    expenseChangePct: null,
  });
  mockDaily.mockResolvedValueOnce([
    { date: '2026-10-02', totalMinor: 10000 },
    { date: '2026-10-05', totalMinor: -10000 },
  ]);
  const tree = await render();
  await pressText(tree, 'Calendar');
  const day = tree.root.findByProps({ testID: 'spending-day-2026-10-05' });
  expect(day.props.accessibilityLabel).toContain('net refund');
  await act(async () => day.props.onPress());
  expect(texts(tree)).toContain('1 entry');
});

it('compares a month still going day for day until the whole month is asked for', async () => {
  const read = jest.mocked(getRangeComparison);
  await render();
  expect(read).toHaveBeenLastCalledWith(
    { start: '2026-10-01', end: '2026-10-31' },
    { start: '2026-09-01', end: '2026-09-20' },
    'month'
  );
});

it('reads the whole month before once What changed is switched to it', async () => {
  const read = jest.mocked(getRangeComparison);
  const tree = await render();
  await pressText(tree, 'Whole month');
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(read).toHaveBeenLastCalledWith(
    { start: '2026-10-01', end: '2026-10-31' },
    { start: '2026-09-01', end: '2026-09-30' },
    'month'
  );
});
