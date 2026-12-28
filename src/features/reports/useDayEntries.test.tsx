/** The entries of the heatmap day under the inspector: read on opening the sheet, newest read wins. */
import { act } from 'react-test-renderer';
import { renderHook } from '@/test-support/renderHook';
import type { Category, Transaction } from '@/types';

const mockList = jest.fn<Promise<Transaction[]>, [unknown]>();
jest.mock('@/db/ledger', () => ({ listTransactions: (args: unknown) => mockList(args) }));
jest.mock('@/db/settings', () => ({ getCachedCurrency: () => 'INR' }));

import { useDayEntries } from './useDayEntries';

type Props = Parameters<typeof useDayEntries>[0];
const tx = (id: string, categoryId: string | null = 'food') =>
  ({ id, type: 'expense', accountId: 'bank', toAccountId: null, categoryId }) as Transaction;
const food = { id: 'food', name: 'Food' } as Category;
const stocks = { id: 'stocks', name: 'Stocks', isSensitive: true } as Category;
const catById = new Map([food, stocks].map((c) => [c.id, c]));
const noSavings = new Set<string>();

let hook: ReturnType<typeof renderHook<ReturnType<typeof useDayEntries>, Props>>;
const props = (over: Partial<Props> = {}): Props => ({
  iso: '2026-10-05',
  hideAmounts: false,
  catById,
  savingsIds: noSavings,
  ...over,
});
beforeEach(() => {
  mockList.mockReset();
  mockList.mockResolvedValue([tx('a')]);
  hook = renderHook(useDayEntries, { initialProps: props({ enabled: false }) });
});
afterEach(() => hook.unmount());
const openDay = async (over: Partial<Props> = {}) => {
  await act(async () => hook.rerender(props(over)));
};

it('starts reading on opening the sheet and does no background day reads', async () => {
  expect(mockList).not.toHaveBeenCalled();
  await openDay();
  expect(mockList).toHaveBeenCalledWith({ fromDate: '2026-10-05', toDate: '2026-10-05', currency: 'INR' });
  expect(hook.result.current.txs?.map((t) => t.id)).toEqual(['a']);
});
it('ignores a slow read after another date opens', async () => {
  let finish!: (value: Transaction[]) => void;
  mockList.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  await openDay();
  await openDay({ iso: '2026-10-08' });
  await act(async () => finish([tx('stale')]));
  expect(hook.result.current.txs?.map((t) => t.id)).toEqual(['a']);
});
it('shows nothing of another day while the new one is read', async () => {
  await openDay();
  mockList.mockImplementationOnce(() => new Promise(() => {}));
  await openDay({ iso: '2026-10-06' });
  expect(hook.result.current.txs).toBeNull();
});

it('does not read the day again when the lists it filters by are rebuilt with the same content', async () => {
  await openDay();
  mockList.mockClear();
  await openDay({ catById: new Map(catById), savingsIds: new Set(noSavings) });
  expect(mockList).not.toHaveBeenCalled();
});

it('leaves savings and investments out while amounts are hidden', async () => {
  const deposit = { ...tx('deposit', null), type: 'transfer', toAccountId: 'pot' } as Transaction;
  const savingsIds = new Set(['pot']);
  mockList.mockResolvedValue([tx('shop'), tx('shares', 'stocks'), deposit]);
  await openDay({ savingsIds });
  expect(hook.result.current.txs?.map((t) => t.id)).toEqual(['shop', 'shares', 'deposit']);
  hook.rerender(props({ savingsIds, hideAmounts: true }));
  expect(hook.result.current.txs?.map((t) => t.id)).toEqual(['shop']);
});

it('reports a failed read, and reads again on retry', async () => {
  mockList.mockRejectedValueOnce(new Error('db locked'));
  await openDay({ iso: '2026-10-09' });
  expect(hook.result.current.error).toBe('db locked');
  await act(async () => hook.result.current.retry());
  expect(hook.result.current.error).toBeNull();
  expect(hook.result.current.txs?.map((t) => t.id)).toEqual(['a']);
});

it('refreshes the selected day with the report after a ledger edit', async () => {
  await openDay();
  expect(hook.result.current.txs?.map((t) => t.id)).toEqual(['a']);
  mockList.mockResolvedValue([tx('edited')]);
  await openDay({ version: 1 });
  expect(hook.result.current.txs?.map((t) => t.id)).toEqual(['edited']);
});
