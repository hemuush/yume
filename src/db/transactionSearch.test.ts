/**
 * searchTransactions on real SQLite: matches note, category name, either transfer account; case-insensitive;
 * literal `%`/`_`; ordering; limit capping; empty-query short-circuit.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  createAccount,
  createCategory,
  createTransaction,
  getSearchTotals,
  searchTransactions,
} from '@/db/ledger';
import { createPerson, recordMoneyGivenToPerson } from '@/db/people';

describe('searchTransactions', () => {
  let bankId: string;
  let walletId: string;
  let diningId: string;
  let groceriesId: string;

  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
    bankId = (
      await createAccount({ name: 'HDFC Savings', type: 'bank', currency: 'INR', openingBalanceMinor: 0 })
    ).id;
    walletId = (
      await createAccount({ name: 'Paytm Wallet', type: 'wallet', currency: 'INR', openingBalanceMinor: 0 })
    ).id;
    diningId = (await createCategory({ name: 'Food & Dining', kind: 'expense' })).id;
    groceriesId = (await createCategory({ name: 'Groceries', kind: 'expense' })).id;

    await createTransaction({
      type: 'expense',
      accountId: bankId,
      categoryId: diningId,
      amountMinor: 42000,
      date: '2026-09-10',
      note: 'Zomato order',
    });
    await createTransaction({
      type: 'expense',
      accountId: bankId,
      categoryId: diningId,
      amountMinor: 68000,
      date: '2026-08-22',
      note: 'Zomato lunch with team',
    });
    await createTransaction({
      type: 'expense',
      accountId: walletId,
      categoryId: groceriesId,
      amountMinor: 15000,
      date: '2026-07-05',
      note: '50% off coupon run',
    });
    await createTransaction({
      type: 'transfer',
      accountId: bankId,
      toAccountId: walletId,
      amountMinor: 100000,
      date: '2026-09-01',
      note: '',
    });
  });

  it('matches by note, case-insensitively and on a partial word', async () => {
    const results = await searchTransactions('zomato');
    expect(results).toHaveLength(2);
    expect(results.every((t) => t.note.toLowerCase().includes('zomato'))).toBe(true);

    const upper = await searchTransactions('ZOMATO');
    expect(upper).toHaveLength(2);
  });

  it('matches by category name even when the note has nothing to do with it', async () => {
    const results = await searchTransactions('groceries');
    expect(results).toHaveLength(1);
    expect(results[0].categoryId).toBe(groceriesId);
  });

  it('matches a transfer by either side’s account name', async () => {
    const bySource = await searchTransactions('HDFC');
    expect(bySource.some((t) => t.type === 'transfer')).toBe(true);

    const byDestination = await searchTransactions('Paytm');
    expect(byDestination.some((t) => t.type === 'transfer')).toBe(true);
  });

  it('treats % and _ as literal characters, not SQL LIKE wildcards', async () => {
    // Without escaping, "50%" would match "50" followed by anything —
    // silently over-matching every note that starts with "50".
    const literal = await searchTransactions('50%');
    expect(literal).toHaveLength(1);
    expect(literal[0].note).toBe('50% off coupon run');

    // A wildcard-only query must not become "match everything": it's a literal search for a percent sign,
    // matching only the one note that has one.
    const bareWildcard = await searchTransactions('%');
    expect(bareWildcard).toHaveLength(1);
    expect(bareWildcard[0].note).toBe('50% off coupon run');

    // No note has a literal underscore; unescaped, "_" would match any single character (everything),
    // so this must come back empty.
    expect(await searchTransactions('_')).toEqual([]);
  });

  it('returns nothing for an empty or whitespace-only query, without touching the database', async () => {
    const read = jest.spyOn(mockTestDb, 'getAllAsync');
    try {
      expect(await searchTransactions('')).toEqual([]);
      expect(await searchTransactions('   ')).toEqual([]);
      expect(read).not.toHaveBeenCalled();
    } finally {
      read.mockRestore();
    }
  });

  it('returns nothing for a query that matches nothing', async () => {
    expect(await searchTransactions('swiggy')).toEqual([]);
  });

  it('orders newest first', async () => {
    const results = await searchTransactions('zomato');
    expect(results.map((t) => t.date)).toEqual(['2026-09-10', '2026-08-22']);
  });

  it('caps at the given limit', async () => {
    expect(await searchTransactions('o')).toHaveLength(3);
    expect(await searchTransactions('o', 2)).toHaveLength(2);
  });

  it('finds an amount as it is shown, with or without ₹ and commas', async () => {
    const byAmount = await searchTransactions('420', 50, '2026-09-26');
    expect(byAmount.map((t) => t.amountMinor)).toEqual([42000]);
    expect((await searchTransactions('₹680', 50, '2026-09-26')).map((t) => t.date)).toEqual(['2026-08-22']);
    expect(await searchTransactions('421', 50, '2026-09-26')).toEqual([]);
  });

  it('finds a day', async () => {
    const onTheDay = await searchTransactions('10 sep', 50, '2026-09-26');
    expect(onTheDay.map((t) => t.note)).toEqual(['Zomato order']);
    expect((await searchTransactions('22/8', 50, '2026-09-26')).map((t) => t.note)).toEqual([
      'Zomato lunch with team',
    ]);
  });

  it('needs every word to match: text, amount and day together', async () => {
    expect((await searchTransactions('zomato 680', 50, '2026-09-26')).map((t) => t.date)).toEqual([
      '2026-08-22',
    ]);
    expect(await searchTransactions('zomato 150', 50, '2026-09-26')).toEqual([]);
    expect(await searchTransactions('zomato 5 jul', 50, '2026-09-26')).toEqual([]);
  });

  it('keeps private entries searchable by text without matching their hidden amounts', async () => {
    const parent = await createCategory({ name: 'Private spending', kind: 'expense', isSensitive: true });
    const child = await createCategory({ name: 'Private child', kind: 'expense', parentId: parent.id });
    const tx = await createTransaction({
      type: 'expense',
      accountId: bankId,
      categoryId: child.id,
      amountMinor: 73100,
      date: '2026-09-10',
      note: 'Private receipt',
    });
    expect((await searchTransactions('731')).map((row) => row.id)).toContain(tx.id);
    expect(await searchTransactions('731', 50, '2026-09-26', true)).toEqual([]);
    expect(
      (await searchTransactions('Private receipt', 50, '2026-09-26', true)).map((row) => row.id)
    ).toContain(tx.id);
    expect((await searchTransactions('420', 50, '2026-09-26', true)).map((row) => row.amountMinor)).toContain(
      42000
    );
  });

  it('finds a friend’s entries by the friend’s name', async () => {
    const friends = await createCategory({ name: 'Friends', kind: 'expense' });
    const rahul = await createPerson({ name: 'Rahul' });
    const given = { accountId: bankId, categoryId: friends.id, amountMinor: 50000, date: '2026-09-12' };
    await recordMoneyGivenToPerson({ personId: rahul.id, ...given });
    await recordMoneyGivenToPerson({ personId: (await createPerson({ name: 'Asha' })).id, ...given });
    expect(await searchTransactions('rahul')).toHaveLength(1);
    expect(await searchTransactions('rahul 500 12 sep 2026')).toHaveLength(1);
    expect(await getSearchTotals('friends')).toMatchObject({ count: 2, spentMinor: 100000 });
  });

  it('finds a day or a month of an earlier year', async () => {
    await createTransaction({
      type: 'expense',
      accountId: bankId,
      categoryId: groceriesId,
      amountMinor: 120000,
      date: '2025-09-24',
      note: 'Shoes',
    });
    for (const q of ['24 sep 2025', '24/9/2025', 'shoes sep 2025'])
      expect((await searchTransactions(q, 50, '2026-09-26')).map((t) => t.note)).toEqual(['Shoes']);
    expect(await searchTransactions('24 sep 2024', 50, '2026-09-26')).toEqual([]);
  });

  it('also finds an entry whose note names the month, paid in another one', async () => {
    const add = (note: string, date: string) =>
      createTransaction({
        type: 'expense',
        accountId: bankId,
        categoryId: groceriesId,
        amountMinor: 9900,
        date,
        note,
      });
    await add('Milk bill Jul 2025', '2025-08-01');
    await add('Bread', '2025-08-02');
    expect((await searchTransactions('jul 2025', 50, '2026-09-26')).map((t) => t.note)).toEqual([
      'Milk bill Jul 2025',
    ]);
    expect((await getSearchTotals('jul 2025', '2026-09-26')).count).toBe(1);
    // Without the year a day is only a day.
    expect(await searchTransactions('milk 1 jul', 50, '2026-09-26')).toEqual([]);
  });

  it('finds a renamed or archived friend, and a name typed with a wildcard only as it is written', async () => {
    const friends = await createCategory({ name: 'Chums', kind: 'expense' });
    const person = await createPerson({ name: 'Zoya_K' });
    await recordMoneyGivenToPerson({
      personId: person.id,
      accountId: bankId,
      categoryId: friends.id,
      amountMinor: 1000,
      date: '2026-09-14',
    });
    expect(await searchTransactions('zoya_k')).toHaveLength(1);
    expect(await searchTransactions('zoya%k')).toEqual([]);
    await mockTestDb.runAsync("UPDATE people SET name = 'Zara', archived = 1 WHERE id = ?", [person.id]);
    expect(await searchTransactions('zara')).toHaveLength(1);
    expect(await searchTransactions('zoya')).toEqual([]);
  });

  it('adds up everything that matched, past the list’s limit, refunds and transfers apart', async () => {
    const trip = await createCategory({ name: 'Goa trip', kind: 'expense' });
    const usd = await createAccount({ name: 'Travel USD', type: 'bank', currency: 'USD' });
    const add = (over: object) =>
      createTransaction({
        type: 'expense',
        accountId: bankId,
        categoryId: trip.id,
        amountMinor: 1000,
        date: '2026-09-13',
        ...over,
      });
    for (let i = 0; i < 60; i++) await add({});
    await add({ type: 'income', isRefund: true, amountMinor: 5000 });
    await add({ accountId: usd.id, amountMinor: 700 });
    await createTransaction({
      type: 'transfer',
      accountId: bankId,
      toAccountId: walletId,
      amountMinor: 9000,
      date: '2026-09-13',
      note: 'goa cash',
    });
    const pay = await createCategory({ name: 'Goa rent', kind: 'income' });
    await add({ type: 'income', categoryId: pay.id, amountMinor: 3000 });
    await add({ type: 'income', categoryId: pay.id, accountId: usd.id, amountMinor: 40 });
    expect(await searchTransactions('goa')).toHaveLength(50);
    expect(await getSearchTotals('goa')).toEqual({
      count: 65,
      spentMinor: 55000,
      receivedMinor: 3000,
      movedMinor: 9000,
      leftOut: 2,
    });
    expect(await getSearchTotals('nothing like it')).toEqual({
      count: 0,
      spentMinor: 0,
      receivedMinor: 0,
      movedMinor: 0,
      leftOut: 0,
    });
    expect(await getSearchTotals('')).toMatchObject({ count: 0 });
  });

  it('leaves hidden amounts out of the total while they are hidden', async () => {
    expect((await getSearchTotals('Private receipt')).spentMinor).toBe(73100);
    expect(await getSearchTotals('Private receipt', undefined, true)).toMatchObject({
      count: 1,
      spentMinor: 0,
      leftOut: 1,
    });
  });
});
