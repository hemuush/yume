/**
 * Select in Activity: many entries moved or deleted in one step with one undo; what is tied to a loan, a person or a
 * refund, or doesn't fit where it is sent, is left alone and counted.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { deleteEntries, moveEntriesToAccount, moveEntriesToCategory, undoBulkChange } from '@/db/bulkEntries';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { createLoan, getLoanSchedule, payInstallment } from '@/db/loans';
import { createPerson, getPersonLedger, recordMoneyGivenToPerson } from '@/db/people';
import { listDeletedEntries } from '@/db/recentlyDeleted';
import { expectRefund } from '@/db/refundTracking';
import { setDefaultCurrency } from '@/db/settings';
import { getSplitParts, saveSplit } from '@/db/splits';
import { bulkMessage } from '@/features/transactions/bulkMessages';

const date = '2026-12-20';
const ids: Record<string, string> = {};
let parts: string[];

const ledger = async () =>
  JSON.stringify(await mockTestDb.getAllAsync('SELECT * FROM transactions ORDER BY id'));

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  for (const [name, type, currency] of [
    ['bank', 'bank', 'INR'],
    ['cash', 'cash', 'INR'],
    ['usd', 'bank', 'USD'],
  ] as const)
    ids[name] = (await createAccount({ name, type, currency, openingBalanceMinor: 0 })).id;
  for (const name of ['food', 'shop', 'emi', 'friends'])
    ids[name] = (await createCategory({ name, kind: 'expense' })).id;
  ids.salary = (await createCategory({ name: 'salary', kind: 'income' })).id;
  const add = async (key: string, over: Partial<Parameters<typeof createTransaction>[0]> = {}) => {
    ids[key] = (
      await createTransaction({
        type: 'expense',
        accountId: ids.bank,
        categoryId: ids.food,
        amountMinor: 1000,
        date,
        ...over,
      })
    ).id;
  };
  await add('a');
  await add('b');
  await add('income', { type: 'income', categoryId: ids.salary });
  await add('refund', { type: 'income', isRefund: true });
  await add('transfer', { type: 'transfer', categoryId: null, toAccountId: ids.cash });
  await add('foreign', { accountId: ids.usd });
  await add('expected');
  await expectRefund(ids.expected, 500, null);
  const split = await saveSplit({
    accountId: ids.bank,
    date,
    parts: [
      { categoryId: ids.food, amountMinor: 10 },
      { categoryId: ids.shop, amountMinor: 20 },
    ],
  });
  parts = (await getSplitParts(split)).map((p) => p.id);
  const loan = await createLoan({
    direction: 'borrowed',
    counterparty: 'HDFC',
    principalMinor: 100_000,
    interestRateAnnualBp: 0,
    tenureMonths: 2,
    startDate: date,
  });
  const [first] = await getLoanSchedule(loan.id);
  await payInstallment(first.id, { accountId: ids.bank, categoryId: ids.emi, paidDate: date });
  ids.loan = (await getLoanSchedule(loan.id))[0].transactionId!;
  const person = await createPerson({ name: 'Asha' });
  await recordMoneyGivenToPerson({
    personId: person.id,
    accountId: ids.bank,
    categoryId: ids.friends,
    amountMinor: 700,
    date,
  });
  ids.person = (await getPersonLedger(person.id))[0].transactionId!;
});

const everything = () => [
  ...['a', 'b', 'income', 'refund', 'transfer', 'foreign', 'expected', 'loan', 'person'].map((k) => ids[k]),
  parts[0],
  'missing',
];

it('moves spending and refunds to a category, says what it left, and undoes it all', async () => {
  const before = await ledger();
  const result = await moveEntriesToCategory(everything(), ids.shop);
  // The smaller part is the one already there, so the picked (bigger) part is in Shop: it needs no move.
  expect(result.changed).toBe(4);
  expect(result.skipped).toEqual({ kind: 1, transfer: 1, refund: 1, loan: 1, person: 1, gone: 1 });
  expect(bulkMessage(result, (what) => `Moved ${what} to shop`)).toBe(
    'Moved 4 entries to shop. Left as is: 1 on a loan, 1 in Friends & family, 1 with a tracked refund, 1 transfer, 1 of the other type (income or spending), 1 already gone.'
  );
  await undoBulkChange(result.undo);
  expect(await ledger()).toBe(before);
});

it('moves entries to another account of the same currency; a split only as a whole', async () => {
  const before = await ledger();
  const part = await moveEntriesToAccount(everything(), ids.cash);
  expect(part.changed).toBe(4);
  expect(part.skipped).toMatchObject({ currency: 1, split: 1, transfer: 1 });
  await undoBulkChange(part.undo);
  expect(await ledger()).toBe(before);
  const whole = await moveEntriesToAccount(parts, ids.cash);
  expect(whole).toMatchObject({ changed: 2, skipped: {} });
  await undoBulkChange(whole.undo);
  expect(await ledger()).toBe(before);
});

it('leaves an entry moved again since where it is now', async () => {
  const before = await ledger();
  const first = await moveEntriesToCategory([ids.a, ids.b], ids.shop);
  const second = await moveEntriesToCategory([ids.b], ids.friends);
  await undoBulkChange(first.undo);
  const rows = await mockTestDb.getAllAsync<{ id: string; category_id: string }>(
    'SELECT id, category_id FROM transactions'
  );
  expect(rows.find((r) => r.id === ids.a)?.category_id).toBe(ids.food);
  expect(rows.find((r) => r.id === ids.b)?.category_id).toBe(ids.friends);
  await undoBulkChange(second.undo);
  await undoBulkChange(first.undo);
  expect(await ledger()).toBe(before);
});

it('deletes into Recently deleted, and one undo empties it again', async () => {
  const before = await ledger();
  const result = await deleteEntries([...everything(), parts[1]]);
  expect(result.changed).toBe(8);
  expect(result.skipped).toEqual({ refund: 1, loan: 1, person: 1, gone: 1 });
  expect(await listDeletedEntries()).toHaveLength(8);
  await undoBulkChange(result.undo);
  expect(await ledger()).toBe(before);
  expect(await listDeletedEntries()).toHaveLength(0);
});
