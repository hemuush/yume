/** Report summaries and tab details load independently and stay scoped to the current period. */
import { act } from 'react-test-renderer';
import { renderHook } from '@/test-support/renderHook';
import type { ReportWindow } from '@/lib/period';

let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
jest.mock('expo-router', () => ({ useFocusEffect: () => {} }));
jest.mock('@/hooks/useLocalDayRefresh', () => ({ useLocalDayRefresh: () => {} }));
const empty = {
  incomeMinor: 0,
  expenseMinor: 0,
  netMinor: 0,
  savingsContributionMinor: 0,
  categoryBreakdown: [],
  incomeBreakdown: [],
};
const mockComparison = jest.fn();
const mockDaily = jest.fn();
const mockCashFlow = jest.fn(async () => [
  { month: '2026-10', label: 'Oct', incomeMinor: 10, expenseMinor: 7, recorded: true },
]);
const mockNetWorth = jest.fn(async () => [{ label: 'Oct', netWorthMinor: 1000 }]);
jest.mock('@/db/reports', () => ({
  getRangeComparison: (...a: unknown[]) => mockComparison(...a),
  getNetWorthTrend: () => mockNetWorth(),
  getMonthlyCashFlow: () => mockCashFlow(),
  getCategoryMonthlyTotals: async () => [
    { categoryId: 'food', name: 'Food', color: '#fff', totalsMinor: [1] },
  ],
  getDailyExpenseTotals: (...a: unknown[]) => mockDaily(...a),
}));
jest.mock('@/db/ledger', () => ({
  listCategories: async () => [{ id: 'food', name: 'Food' }],
  listAccounts: async () => [{ id: 'bank', type: 'bank' }],
}));
jest.mock('@/db/budgets', () => ({ listBudgetsForMonth: async () => [] }));
jest.mock('@/db/tidyUp', () => ({ findStartingBalances: async () => [{ categoryName: 'Opening' }] }));

import { useReportsData } from './useReportsData';

const october: ReportWindow = { granularity: 'month', offset: 0 };
const september: ReportWindow = { granularity: 'month', offset: -1 };
type Props = { c: ReportWindow };
type Hook = ReturnType<typeof renderHook<ReturnType<typeof useReportsData>, Props>>;
let hook: Hook;
beforeEach(() => {
  mockHide = false;
  mockComparison.mockReset();
  mockComparison.mockResolvedValue({ period: 'month', current: empty, previous: empty });
  mockDaily.mockReset();
  mockCashFlow.mockClear();
  mockNetWorth.mockClear();
  mockDaily.mockResolvedValue([{ date: '2026-10-02', totalMinor: 5 }]);
  hook = renderHook<ReturnType<typeof useReportsData>, Props>(({ c }) => useReportsData(c), {
    initialProps: { c: october },
  });
});
afterEach(() => hook.unmount());
const load = (c = october) =>
  act(async () => {
    await hook.result.current.load(c);
  });

it('publishes totals while the daily breakdown is still loading', async () => {
  let finish!: (rows: { date: string; totalMinor: number }[]) => void;
  mockDaily.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  await load();
  expect(hook.result.current.ready).toBe(true);
  expect(hook.result.current.sectionReady).toBe(false);
  await act(async () => finish([]));
  expect(hook.result.current.sectionReady).toBe(true);
});

it('keeps the charts on screen while a fresh load of the same period reads them again', async () => {
  await load();
  const before = hook.result.current;
  expect(before.sectionReady).toBe(true);
  let finish!: (rows: { date: string; totalMinor: number }[]) => void;
  mockDaily.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  await load();
  expect(hook.result.current.sectionReady).toBe(true);
  expect(hook.result.current.series).toBe(before.series);
  await act(async () => finish([{ date: '2026-10-02', totalMinor: 9 }]));
  expect(hook.result.current.series?.current).toEqual([{ date: '2026-10-02', totalMinor: 9 }]);
});

it('keeps the charts and still says so when a fresh load of them fails', async () => {
  await load();
  mockDaily.mockRejectedValueOnce(new Error('daily read failed'));
  await load();
  expect(hook.result.current.sectionReady).toBe(true);
  expect(hook.result.current.sectionError).toBe('daily read failed');
  await act(async () => hook.result.current.retrySection());
  expect(hook.result.current.sectionError).toBeNull();
});

it('keeps the summary available when a detail read fails and lets the detail retry', async () => {
  mockDaily.mockRejectedValueOnce(new Error('daily read failed'));
  await load();
  expect(hook.result.current.ready).toBe(true);
  expect(hook.result.current.sectionError).toBe('daily read failed');
  await act(async () => hook.result.current.retrySection());
  expect(hook.result.current.sectionReady).toBe(true);
  expect(hook.result.current.sectionError).toBeNull();
  expect(mockComparison).toHaveBeenCalledTimes(1);
});

it('is not ready for a period whose data has not landed, however much of another is held', async () => {
  await load();
  expect(hook.result.current.ready).toBe(true);
  hook.rerender({ c: september });
  expect(hook.result.current.ready).toBe(false);
  await load(september);
  expect(hook.result.current.ready).toBe(true);
});

it('keeps the very same lists when a reload finds nothing new, and counts the load', async () => {
  await load();
  const before = hook.result.current;
  mockDaily.mockResolvedValue([{ date: '2026-10-02', totalMinor: 5 }]);
  await load();
  const after = hook.result.current;
  expect(after.version).toBe(2);
  expect(after.daily).toBe(before.daily);
  expect(after.trend).toBe(before.trend);
  expect(after.cashFlow).toBe(before.cashFlow);
  expect(after.categories).toBe(before.categories);
  expect(after.savingsIds).toBe(before.savingsIds);
});

it('withholds the previous Trends charts while privacy-scoped chart data loads', async () => {
  await load();
  expect(hook.result.current.trendsReady).toBe(true);
  let finish!: (rows: Awaited<ReturnType<typeof mockCashFlow>>) => void;
  mockCashFlow.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  mockHide = true;
  await act(async () => hook.rerender({ c: october }));
  await load();
  expect(hook.result.current.ready).toBe(true);
  expect(hook.result.current.trendsReady).toBe(false);
  expect(hook.result.current.cashFlow).toEqual([]);
  await act(async () => finish([]));
  expect(hook.result.current.trendsReady).toBe(true);
});

it('lets only the newest load write, even when an earlier one finishes last', async () => {
  let finishFirst!: (v: unknown) => void;
  mockComparison.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)));
  let first!: Promise<boolean>;
  act(() => {
    first = hook.result.current.load(september);
  });
  hook.rerender({ c: october });
  await load(october);
  await act(async () => {
    finishFirst({ period: 'month', current: { ...empty, expenseMinor: 999 }, previous: empty });
    await first;
  });
  expect(hook.result.current.comparison?.current.expenseMinor).toBe(0);
  expect(hook.result.current.version).toBe(1);
});

it('says what went wrong when nothing has loaded, and recovers on the next load', async () => {
  mockComparison.mockRejectedValueOnce(new Error('db locked'));
  await load();
  expect(hook.result.current.status).toBe('error');
  expect(hook.result.current.errorText).toBe('db locked');
  expect(hook.result.current.ready).toBe(false);
  await load();
  expect(hook.result.current.status).toBe('ready');
  expect(hook.result.current.errorText).toBeNull();
});

it('drops the net worth trend while private amounts are hidden, even with only an everyday account', async () => {
  mockHide = true;
  hook.rerender({ c: october });
  await load();
  expect(hook.result.current.savingsIds.size).toBe(0);
  expect(mockNetWorth).not.toHaveBeenCalled();
  expect(hook.result.current.netWorthTrend).toEqual([]);
});

it('reads Trends once per load, not again when the rest of the page becomes ready', async () => {
  await load();
  expect(hook.result.current.sectionReady).toBe(true);
  expect(hook.result.current.trendsReady).toBe(true);
  expect(mockCashFlow).toHaveBeenCalledTimes(1);
  expect(mockNetWorth).toHaveBeenCalledTimes(1);
});

it('keeps the rest of the page ready when Trends fail, and retries only what failed', async () => {
  mockCashFlow.mockRejectedValueOnce(new Error('trends read failed'));
  await load();
  expect(hook.result.current.sectionReady).toBe(true);
  expect(hook.result.current.trendsReady).toBe(false);
  expect(hook.result.current.daily).toEqual([{ date: '2026-10-02', totalMinor: 5 }]);
  expect(hook.result.current.trendsError).toBe('trends read failed');
  await act(async () => hook.result.current.retryTrends());
  expect(hook.result.current.trendsReady).toBe(true);
  expect(hook.result.current.trendsError).toBeNull();
});

it('retires the previous month at midnight even when the cursor is unchanged', async () => {
  jest.useFakeTimers({ now: new Date(2026, 9, 31, 23, 59) });
  try {
    await load();
    expect(hook.result.current.range.start).toBe('2026-10-01');
    jest.setSystemTime(new Date(2026, 10, 1, 0, 1));
    hook.rerender({ c: october });
    expect(hook.result.current.ready).toBe(false);
    await load();
    expect(hook.result.current.ready).toBe(true);
    expect(hook.result.current.range.start).toBe('2026-11-01');
  } finally {
    jest.useRealTimers();
  }
});
