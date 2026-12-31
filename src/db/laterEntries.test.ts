/** An entry dated after today is not in the account yet: balances leave it out, and warnings read it by its day. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createTransaction, getAccountBalance, listAccounts } from '@/db/ledger';
import { listLaterEntries } from '@/db/laterEntries';
import { setDefaultCurrency } from '@/db/settings';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
});

it('counts an entry from its day, on both sides of a transfer', async () => {
  const today = toLocalIsoDate(new Date());
  const tomorrow = addDaysToIsoDate(today, 1);
  const bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 100_000 })).id;
  const pot = (await createAccount({ name: 'Pot', type: 'savings' })).id;
  await createTransaction({
    type: 'transfer',
    accountId: bank,
    toAccountId: pot,
    amountMinor: 30_000,
    date: tomorrow,
  });

  const balances = new Map((await listAccounts()).map((a) => [a.id, a.currentBalanceMinor]));
  expect([balances.get(bank), balances.get(pot)]).toEqual([100_000, 0]);
  expect(await getAccountBalance(bank)).toBe(100_000);
  expect(await listLaterEntries(today)).toEqual(
    expect.arrayContaining([
      { accountId: bank, date: tomorrow, amountMinor: -30_000 },
      { accountId: pot, date: tomorrow, amountMinor: 30_000 },
    ])
  );
  expect(await listLaterEntries(tomorrow)).toEqual([]);
});
