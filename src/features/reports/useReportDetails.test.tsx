/** What Reports reads on top of a period's main load: fetched once the period's data has landed, and again after a reload. */
import { act } from 'react-test-renderer';
import { renderHook } from '@/test-support/renderHook';

const mockSplit = jest.fn();
const mockAccounts = jest.fn();
jest.mock('@/db/reports', () => ({
  getSubcategoryBreakdown: (...a: unknown[]) => mockSplit(...a),
  getAccountBreakdown: (...a: unknown[]) => mockAccounts(...a),
}));

import { useReportDetails } from './useReportDetails';

type Props = Parameters<typeof useReportDetails>[0];
const month = { granularity: 'month', offset: 0 } as const;
const props = (over: Partial<Props> = {}): Props => ({
  cursor: month,
  cursorKey: 'month:0',
  hideAmounts: false,
  ready: true,
  version: 1,
  flow: 'expense',
  group: 'category',
  selectedCat: null,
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
  [mockSplit, mockAccounts].forEach((m) => m.mockReset());
  mockSplit.mockResolvedValue([{ categoryId: 'sub' }]);
  mockAccounts.mockResolvedValue([{ accountId: 'bank' }]);
});
afterEach(() => hook.unmount());

it('reads nothing until the period’s own data has landed, so nothing is read twice for one step', async () => {
  await mount({ ready: false, group: 'account' });
  expect(mockAccounts).not.toHaveBeenCalled();
  await show({ ready: true, version: 2, group: 'account' });
  expect(mockAccounts).toHaveBeenCalledTimes(1);
});

it('reads again after a fresh load of the same period, and not for a re-render', async () => {
  await mount({ group: 'account' });
  await show({ group: 'account' });
  expect(mockAccounts).toHaveBeenCalledTimes(1);
  await show({ version: 2, group: 'account' });
  expect(mockAccounts).toHaveBeenCalledTimes(2);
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
  mockAccounts.mockRejectedValueOnce(new Error('db locked'));
  await mount({ group: 'account' });
  expect(hook.result.current.errors).toEqual({ accounts: 'db locked' });
  await act(async () => hook.result.current.retry());
  expect(hook.result.current.errors).toEqual({});
  expect(hook.result.current.accounts?.items).toEqual([{ accountId: 'bank' }]);
});

it('forgets a failure when the period, filter or flow changes', async () => {
  mockAccounts.mockRejectedValueOnce(new Error('db locked'));
  await mount({ group: 'account' });
  expect(Object.keys(hook.result.current.errors)).toEqual(['accounts']);
  await show({ group: 'account', cursorKey: 'month:-1', cursor: { granularity: 'month', offset: -1 } });
  expect(hook.result.current.errors).toEqual({});
});
