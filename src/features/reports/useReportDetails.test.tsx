/** What Reports reads on top of a period's main load: fetched once the period's data has landed, and again after a reload. */
import { act } from 'react-test-renderer';
import { renderHook } from '@/test-support/renderHook';
import { toLocalIsoDate } from '@/lib/date';

const mockLargest = jest.fn();
const mockSplit = jest.fn();
const mockAccounts = jest.fn();
const mockDaily = jest.fn();
jest.mock('@/db/reports', () => ({
  getLargestExpenses: (...a: unknown[]) => mockLargest(...a),
  getSubcategoryBreakdown: (...a: unknown[]) => mockSplit(...a),
  getAccountBreakdown: (...a: unknown[]) => mockAccounts(...a),
  getDailyExpenseTotals: (...a: unknown[]) => mockDaily(...a),
  getMonthPaceInputs: async () => ({ everydaySpentMinor: 0, dueRestOfMonthMinor: 0 }),
}));

import { useReportDetails, BIGGEST_COUNT } from './useReportDetails';

type Props = Parameters<typeof useReportDetails>[0];
const month = { granularity: 'month', offset: 0 } as const;
const cats: Props['categories'] = [];
const props = (over: Partial<Props> = {}): Props => ({
  cursor: month,
  cursorKey: 'month:0',
  hideAmounts: false,
  ready: true,
  version: 1,
  flow: 'expense',
  group: 'category',
  selectedCat: null,
  categories: cats,
  ...over,
});
let hook: ReturnType<typeof renderHook<ReturnType<typeof useReportDetails>, Props>>;
const mount = async (over: Partial<Props> = {}) => {
  await act(async () => {
    hook = renderHook(useReportDetails, { initialProps: props(over) });
  });
};
const show = (over: Partial<Props>) =>
  act(async () => {
    hook.rerender(props(over));
  });
beforeEach(() => {
  [mockLargest, mockSplit, mockAccounts, mockDaily].forEach((m) => m.mockReset());
  mockLargest.mockResolvedValue([{ id: 'big' }]);
  mockSplit.mockResolvedValue([{ categoryId: 'sub' }]);
  mockAccounts.mockResolvedValue([{ accountId: 'bank' }]);
  mockDaily.mockResolvedValue([{ date: '2026-10-02', totalMinor: 1 }]);
});
afterEach(() => hook.unmount());

it('reads the biggest spends of the period up to today, once, and keys them to what they were read for', async () => {
  await mount();
  expect(mockLargest).toHaveBeenCalledTimes(1);
  const [range, count, hide, cat] = mockLargest.mock.calls[0];
  expect(count).toBe(BIGGEST_COUNT);
  expect([hide, cat]).toEqual([false, undefined]);
  const today = toLocalIsoDate(new Date());
  expect(range).toEqual({ start: `${today.slice(0, 7)}-01`, end: today });
  expect(hook.result.current.largest?.key).toBe(hook.result.current.largestKey);
});

it('reads nothing until the period’s own data has landed, so nothing is read twice for one step', async () => {
  await mount({ ready: false });
  expect(mockLargest).not.toHaveBeenCalled();
  await show({ ready: true, version: 2 });
  expect(mockLargest).toHaveBeenCalledTimes(1);
});

it('reads again after a fresh load of the same period, and not for a re-render', async () => {
  await mount();
  await show({});
  expect(mockLargest).toHaveBeenCalledTimes(1);
  await show({ version: 2 });
  expect(mockLargest).toHaveBeenCalledTimes(2);
});

it('keeps the rows on screen until a fresh load of the same period lands', async () => {
  await mount({ selectedCat: 'food', group: 'account' });
  let finish!: (rows: unknown[]) => void;
  mockLargest.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  await show({ selectedCat: 'food', group: 'account', version: 2 });
  expect(hook.result.current.largest?.items).toEqual([{ id: 'big' }]);
  expect(hook.result.current.split?.items).toEqual([{ categoryId: 'sub' }]);
  expect(hook.result.current.accounts?.items).toEqual([{ accountId: 'bank' }]);
  await act(async () => finish([{ id: 'bigger' }]));
  expect(hook.result.current.largest?.items).toEqual([{ id: 'bigger' }]);
});

it('drops rows read before a category was made private while amounts are hidden', async () => {
  await mount({ hideAmounts: true, group: 'account' });
  expect(hook.result.current.largest?.items).toEqual([{ id: 'big' }]);
  mockLargest.mockImplementationOnce(() => new Promise(() => {}));
  mockAccounts.mockRejectedValueOnce(new Error('db locked'));
  await show({
    hideAmounts: true,
    group: 'account',
    version: 2,
    categories: [{ id: 'x' }] as Props['categories'],
  });
  expect(hook.result.current.largest).toBeNull();
  expect(hook.result.current.accounts).toBeNull();
});

it('shows the rows again when a category is made private and back before they were read', async () => {
  const list = () => [{ id: 'x' }] as Props['categories'];
  const over = { hideAmounts: true, group: 'account' } as const;
  await mount({ ...over, categories: list() });
  mockLargest.mockImplementationOnce(() => new Promise(() => {}));
  mockAccounts.mockImplementationOnce(() => new Promise(() => {}));
  await show({ ...over, version: 2, categories: [{ id: 'x', isSensitive: true }] as Props['categories'] });
  await show({ ...over, version: 3, categories: list() });
  expect(hook.result.current.largest?.items).toEqual([{ id: 'big' }]);
  expect(hook.result.current.accounts?.items).toEqual([{ accountId: 'bank' }]);
});

it('never shows one period’s subcategories under another', async () => {
  await mount({ selectedCat: 'food' });
  mockSplit.mockImplementationOnce(() => new Promise(() => {}));
  await show({ selectedCat: 'food', cursorKey: 'month:-1', cursor: { granularity: 'month', offset: -1 } });
  expect(hook.result.current.split).toBeNull();
});

it('reads a picked category’s subcategories only while one is picked', async () => {
  await mount();
  expect(mockSplit).not.toHaveBeenCalled();
  await show({ selectedCat: 'food' });
  expect(mockSplit).toHaveBeenCalledWith('food', expect.anything(), 'expense');
  expect(hook.result.current.split?.id).toBe('food');
});

it('reads the accounts only when the breakdown is grouped by account, keyed to the period and flow', async () => {
  await mount();
  expect(mockAccounts).not.toHaveBeenCalled();
  await show({ group: 'account' });
  expect(mockAccounts).toHaveBeenCalledTimes(1);
  expect(hook.result.current.accounts?.key).toBe(hook.result.current.accountsKey);
  expect(hook.result.current.accountsKey).toBe('month:0|expense|false');
});

it('says which read failed, and reads again on retry', async () => {
  mockLargest.mockRejectedValueOnce(new Error('db locked'));
  await mount();
  expect(hook.result.current.errors).toEqual({ largest: 'db locked' });
  await act(async () => hook.result.current.retry());
  expect(hook.result.current.errors).toEqual({});
  expect(hook.result.current.largest?.items).toEqual([{ id: 'big' }]);
});

it.each([
  ['period', { cursorKey: 'month:-1', cursor: { granularity: 'month', offset: -1 } }, []],
  ['privacy filter', { hideAmounts: true }, ['split']],
  ['flow', { flow: 'income' }, ['largest']],
  ['picked category', { selectedCat: 'rent' }, ['accounts', 'largest']],
  ['grouping', { group: 'category' }, ['largest', 'split']],
] as [string, Partial<Props>, string[]][])(
  'forgets a failure when the %s it was read for changes, and keeps one nothing reads again',
  async (_name, change, kept) => {
    const open = { selectedCat: 'food', group: 'account' } as const;
    for (const read of [mockLargest, mockSplit, mockAccounts])
      read.mockRejectedValueOnce(new Error('db locked'));
    await mount(open);
    expect(Object.keys(hook.result.current.errors).sort()).toEqual(['accounts', 'largest', 'split']);
    await show({ ...open, ...change });
    expect(Object.keys(hook.result.current.errors).sort()).toEqual(kept);
  }
);

it('forgets a failure once a fresh load of the same period succeeds', async () => {
  mockLargest.mockRejectedValueOnce(new Error('db locked'));
  mockSplit.mockRejectedValueOnce(new Error('split failed'));
  await mount({ selectedCat: 'food' });
  expect(hook.result.current.errors).toEqual({ largest: 'db locked', split: 'split failed' });
  await show({ selectedCat: 'food', version: 2 });
  expect(hook.result.current.errors).toEqual({});
});

it('forgets a failed account breakdown once it loads', async () => {
  mockAccounts.mockRejectedValueOnce(new Error('accounts failed'));
  await mount({ group: 'account' });
  expect(hook.result.current.errors).toEqual({ accounts: 'accounts failed' });
  await show({ group: 'account', version: 2 });
  expect(hook.result.current.errors).toEqual({});
});
