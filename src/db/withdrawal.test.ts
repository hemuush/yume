/** Money out of an investment is saved with what is left of it, so it never shows below zero with old units. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createTransaction, listAccounts, listTransactions } from '@/db/ledger';
import { addValuation, listValuations } from '@/db/valuations';
import { setDefaultCurrency } from '@/db/settings';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { expectedLeft, withdrawalAsks } from '@/lib/withdrawal';
import type { StagedTx } from '@/types/entry';

const today = toLocalIsoDate(new Date());
const earlier = addDaysToIsoDate(today, -20);
let bank: string;
let fund: string;

beforeEach(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await mockTestDb.execAsync('DELETE FROM transactions; DELETE FROM accounts;');
  await setDefaultCurrency('INR');
  bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 0 })).id;
  fund = (
    await createAccount({ name: 'Fund', type: 'savings', tracked: true, openingBalanceMinor: 10000000 })
  ).id;
  await addValuation(fund, { date: earlier, valueMinor: 10000000, units: 100 });
});

const holding = async () => (await listAccounts()).find((a) => a.id === fund)!;
const row = (over: Partial<StagedTx>): StagedTx => ({
  id: 'r1',
  kind: 'transaction',
  type: 'transfer',
  accountId: fund,
  toAccountId: bank,
  categoryId: null,
  label: 'Transfer',
  categoryIcon: 'swap-horizontal',
  categoryColor: '#000000',
  amountMinor: 12000000,
  date: today,
  note: '',
  ...over,
});

describe('a withdrawal from an investment', () => {
  it('asks once per holding, and says when more is taken out than it was worth', async () => {
    const accounts = await listAccounts();
    const [ask] = withdrawalAsks([row({})], accounts, today);
    expect(ask).toMatchObject({ amountMinor: 12000000, valueMinor: 10000000, rowId: 'r1' });
    expect(expectedLeft(ask)).toBeNull();

    const both = withdrawalAsks(
      [
        row({ amountMinor: 3000000 }),
        row({ id: 'r2', amountMinor: 1000000, accountId: bank, toAccountId: fund }),
        row({ id: 'r3', amountMinor: 500, type: 'expense', accountId: bank, toAccountId: null }),
      ],
      accounts,
      today
    );
    expect(both).toHaveLength(1);
    expect(both[0].rowId).toBe('r2');
    expect(expectedLeft(both[0])).toBe(8000000);
  });

  it('does not ask about money going in, a withdrawal to come, or one before the last value', async () => {
    const accounts = await listAccounts();
    for (const quiet of [
      row({ accountId: bank, toAccountId: fund }),
      row({ date: addDaysToIsoDate(today, 3) }),
      row({ date: addDaysToIsoDate(earlier, -1) }),
    ]) {
      expect(withdrawalAsks([quiet], accounts, today)).toEqual([]);
    }
  });

  it('saves nothing left, and no units, when it was all sold', async () => {
    await createTransaction({
      ...row({}),
      holdingsLeft: [{ accountId: fund, valueMinor: 0, units: 0 }],
    });
    const after = await holding();
    expect(after.currentBalanceMinor).toBe(0);
    expect(after.investment).toMatchObject({ units: 0, valuedAt: today, gainMinor: 2000000 });
  });

  it('saves what the rest is worth, and leaves units alone when they were not asked for', async () => {
    await createTransaction({
      ...row({ amountMinor: 3000000 }),
      holdingsLeft: [{ accountId: fund, valueMinor: 7500000 }],
    });
    const after = await holding();
    expect(after.currentBalanceMinor).toBe(7500000);
    expect(after.investment?.units).toBe(100);
    expect(await listValuations(fund)).toHaveLength(2);
  });

  it('saves neither when the value can’t be saved', async () => {
    await expect(
      createTransaction({ ...row({}), holdingsLeft: [{ accountId: fund, valueMinor: -1 }] })
    ).rejects.toThrow('what it is worth');
    expect(await listTransactions({})).toEqual([]);
    expect((await holding()).currentBalanceMinor).toBe(10000000);
  });
});
