/**
 * Tidy up on real SQLite: repeat pairs ("Keep both" hides; deleting the newer is undoable), loan/person entries
 * skipped; old balances logged as income move to opening balance (balance kept, income lowered, undoable).
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, getAccountBalance } from '@/db/ledger';
import { getPeriodSummary } from '@/db/reports';
import {
  getTidyUpReport,
  tidyUpCount,
  keepRepeatGroup,
  keepAsIncome,
  deleteNewestOfGroup,
  undoDeleteNewestOfGroup,
  moveToOpeningBalance,
  undoMoveToOpeningBalance,
} from '@/db/tidyUp';

const run = (sql: string, params: any[] = []) => mockTestDb.runAsync(sql, params);
const september = { start: '2026-09-01', end: '2026-09-30' };

let bank: string;
let savings: string;
let food: string;
let previous: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  bank = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 })).id;
  savings = (
    await createAccount({ name: 'Savings', type: 'savings', currency: 'INR', openingBalanceMinor: 0 })
  ).id;
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  previous = (await createCategory({ name: 'Previous', kind: 'income' })).id;
  const salary = (await createCategory({ name: 'Salary', kind: 'income' })).id;

  const expense = (amountMinor: number, date: string) =>
    createTransaction({ type: 'expense', accountId: bank, categoryId: food, amountMinor, date });
  await expense(5000, '2026-09-23');
  await expense(5000, '2026-09-23'); // a pair
  await expense(4000, '2026-09-21');
  await expense(4000, '2026-09-21'); // another pair
  await expense(4000, '2026-09-22'); // same amount, different day: not a pair
  const move = {
    type: 'transfer' as const,
    accountId: savings,
    toAccountId: bank,
    amountMinor: 200000,
    date: '2026-09-20',
  };
  await createTransaction(move);
  await createTransaction(move); // a transfer pair

  // A pair where one side is a Friends & Family entry's cash: not a plain pair.
  const linked = await expense(7000, '2026-09-10');
  await expense(7000, '2026-09-10');
  await run(`INSERT INTO people (id, name) VALUES ('p1', 'A friend')`);
  await run(
    `INSERT INTO person_ledger_entries (id, person_id, amount_minor, date, transaction_id) VALUES ('e1', 'p1', 7000, '2026-09-10', ?)`,
    [linked.id]
  );

  await createTransaction({
    type: 'income',
    accountId: bank,
    categoryId: previous,
    amountMinor: 1_000_000,
    date: '2026-09-01',
  });
  // The same "old money" category used again in an earlier month: one group, not two items.
  await createTransaction({
    type: 'income',
    accountId: bank,
    categoryId: previous,
    amountMinor: 200_000,
    date: '2026-08-01',
  });
  await createTransaction({
    type: 'income',
    accountId: bank,
    categoryId: salary,
    amountMinor: 8_000_000,
    date: '2026-09-01',
  });
});

describe('tidy up', () => {
  it('finds each kind of thing, and counts them', async () => {
    const report = await getTidyUpReport();
    expect(report.repeats.map((g) => [g.type, g.amountMinor, g.date, g.ids.length])).toEqual([
      ['expense', 5000, '2026-09-23', 2],
      ['expense', 4000, '2026-09-21', 2],
      ['transfer', 200000, '2026-09-20', 2],
    ]);
    expect(report.repeats[2]).toMatchObject({ accountName: 'Savings', toAccountName: 'Bank' });
    expect(
      report.startingBalances.map((g) => [
        g.categoryName,
        g.ids.length,
        g.totalMinor,
        g.firstDate,
        g.lastDate,
      ])
    ).toEqual([['Previous', 2, 1_200_000, '2026-08-01', '2026-09-01']]);
    expect(tidyUpCount(report)).toBe(3 + 1);
  });

  it('forgets a pair you keep', async () => {
    const [first] = (await getTidyUpReport()).repeats;
    await keepRepeatGroup(first.key);
    expect((await getTidyUpReport()).repeats.map((g) => g.key)).not.toContain(first.key);
  });

  it('deletes the newer entry of a pair, and can put it back', async () => {
    const group = (await getTidyUpReport()).repeats.find((g) => g.amountMinor === 4000)!;
    const before = await getAccountBalance(bank);
    const snapshot = await deleteNewestOfGroup(group);
    expect(await getAccountBalance(bank)).toBe(before + 4000);
    expect((await getTidyUpReport()).repeats.some((g) => g.amountMinor === 4000)).toBe(false);

    await undoDeleteNewestOfGroup(snapshot);
    expect(await getAccountBalance(bank)).toBe(before);
  });

  it('moves a group of old balances into the opening balance: same balance, less income — and back', async () => {
    const [group] = (await getTidyUpReport()).startingBalances;
    const august = { start: '2026-08-01', end: '2026-08-31' };
    const balanceBefore = await getAccountBalance(bank);
    const septemberBefore = (await getPeriodSummary(september)).incomeMinor;
    const augustBefore = (await getPeriodSummary(august)).incomeMinor;

    const move = await moveToOpeningBalance(group);
    expect(await getAccountBalance(bank)).toBe(balanceBefore);
    expect((await getPeriodSummary(september)).incomeMinor).toBe(septemberBefore - 1_000_000);
    expect((await getPeriodSummary(august)).incomeMinor).toBe(augustBefore - 200_000);
    expect((await getTidyUpReport()).startingBalances).toEqual([]);

    await undoMoveToOpeningBalance(move);
    expect(await getAccountBalance(bank)).toBe(balanceBefore);
    expect((await getPeriodSummary(september)).incomeMinor).toBe(septemberBefore);
    expect((await getPeriodSummary(august)).incomeMinor).toBe(augustBefore);
  });

  it('moves nothing when an entry was edited after Tidy up loaded', async () => {
    const [group] = (await getTidyUpReport()).startingBalances;
    const balanceBefore = await getAccountBalance(bank);
    await run('UPDATE transactions SET amount_minor = amount_minor + 100 WHERE id = ?', [group.ids[0]]);
    await expect(moveToOpeningBalance(group)).rejects.toThrow('changed');
    await run('UPDATE transactions SET amount_minor = amount_minor - 100 WHERE id = ?', [group.ids[0]]);
    expect(await getAccountBalance(bank)).toBe(balanceBefore);
  });

  it('excludes a tracked refund from repeat suggestions', async () => {
    const purchase = await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 9300,
      date: '2026-07-01',
    });
    const refund = {
      type: 'income' as const,
      isRefund: true,
      accountId: bank,
      categoryId: food,
      amountMinor: 9300,
      date: '2026-07-02',
    };
    const tracked = await createTransaction(refund);
    await createTransaction(refund);
    await run(
      "INSERT INTO refund_expectations (id, transaction_id, expected_amount_minor) VALUES ('expect-tidy', ?, 9300)",
      [purchase.id]
    );
    await run(
      "INSERT INTO refund_receipts (id, expectation_id, transaction_id) VALUES ('receipt-tidy', 'expect-tidy', ?)",
      [tracked.id]
    );
    expect((await getTidyUpReport()).repeats.some((group) => group.ids.includes(tracked.id))).toBe(false);
  });

  it('keeps an entry recategorized as salary after the suggestions loaded', async () => {
    const [group] = (await getTidyUpReport()).startingBalances;
    const other = await createCategory({ name: 'New salary', kind: 'income' });
    const [id] = group.ids;
    await run('UPDATE transactions SET category_id = ? WHERE id = ?', [other.id, id]);
    try {
      await expect(moveToOpeningBalance(group)).rejects.toThrow('changed');
    } finally {
      await run('UPDATE transactions SET category_id = ? WHERE id = ?', [previous, id]);
    }
  });

  it('undoes by subtracting what was moved, so a later opening-balance edit survives', async () => {
    const [group] = (await getTidyUpReport()).startingBalances;
    const move = await moveToOpeningBalance(group);
    await run('UPDATE accounts SET opening_balance_minor = opening_balance_minor + 500 WHERE id = ?', [bank]);
    const balanceEdited = await getAccountBalance(bank);
    await undoMoveToOpeningBalance(move);
    expect(await getAccountBalance(bank)).toBe(balanceEdited);
    await run('UPDATE accounts SET opening_balance_minor = opening_balance_minor - 500 WHERE id = ?', [bank]);
  });

  it('leaves an old balance you say is real income', async () => {
    const [group] = (await getTidyUpReport()).startingBalances;
    await keepAsIncome(group.key);
    expect((await getTidyUpReport()).startingBalances).toEqual([]);
  });

  it('names the currency of each group, so a foreign pair is not shown in rupees', async () => {
    const usd = (await createAccount({ name: 'Wise', type: 'bank', currency: 'USD', openingBalanceMinor: 0 }))
      .id;
    const lunch = () =>
      createTransaction({
        type: 'expense',
        accountId: usd,
        categoryId: food,
        amountMinor: 5000,
        date: '2026-09-12',
      });
    await lunch();
    await lunch();
    await createTransaction({
      type: 'income',
      accountId: usd,
      categoryId: previous,
      amountMinor: 300_000,
      date: '2026-09-02',
    });
    const report = await getTidyUpReport();
    expect(report.repeats.find((g) => g.accountName === 'Wise')?.currency).toBe('USD');
    expect(report.repeats.find((g) => g.accountName === 'Bank')?.currency).toBe('INR');
    expect(report.startingBalances.find((g) => g.accountName === 'Wise')?.currency).toBe('USD');
  });
});
