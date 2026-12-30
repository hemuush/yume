/**
 * Recently deleted: entries wait 30 days and restore as they were; Undo removes one from the list;
 * a taken-back "Log again" never lands here; a missing account blocks restore; a backup restore clears all.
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
  deleteAccount,
  deleteCategory,
  deleteTransaction,
  getAccountTransactionCount,
  restoreTransaction,
  listTransactions,
} from '@/db/ledger';
import {
  listDeletedEntries,
  countDeletedEntries,
  restoreDeletedEntry,
  emptyDeletedEntries,
  purgeExpiredDeletedEntries,
  daysLeftOf,
  KEEP_DAYS,
} from './recentlyDeleted';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';
import { saveSplit, deleteSplit } from './splits';

let bank: string;
let food: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
});

beforeEach(async () => {
  for (const table of ['deleted_entries', 'transactions', 'categories', 'accounts']) {
    await mockTestDb.runAsync(`DELETE FROM ${table}`);
  }
  bank = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 })).id;
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
});

async function lunch() {
  return createTransaction({
    type: 'expense',
    accountId: bank,
    categoryId: food,
    amountMinor: 18_000,
    date: '2026-09-26',
    note: 'Lunch',
  });
}

describe('Recently deleted', () => {
  it('expires entries while the app stays running, without requiring a startup purge', async () => {
    const transaction = await lunch();
    await deleteTransaction(transaction.id);
    const later = new Date(Date.now() + (KEEP_DAYS + 1) * 86_400_000);
    expect(await listDeletedEntries(later)).toEqual([]);
    expect(await countDeletedEntries(later)).toBe(0);
    await expect(restoreDeletedEntry(transaction.id, later)).rejects.toThrow('no longer');
    expect(await listTransactions()).toHaveLength(0);
  });
  it('keeps a deleted entry, and restores it exactly as it was', async () => {
    const tx = await lunch();
    await deleteTransaction(tx.id);
    expect(await listTransactions()).toHaveLength(0);
    const kept = await listDeletedEntries();
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ id: tx.id, amountMinor: 18_000, note: 'Lunch', blockedReason: null });
    expect(await countDeletedEntries()).toBe(1);

    await restoreDeletedEntry(tx.id);
    const back = await listTransactions();
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ id: tx.id, amountMinor: 18_000, date: '2026-09-26', accountId: bank });
    expect(await countDeletedEntries()).toBe(0);
  });

  it('Undo takes it off the list', async () => {
    const tx = await lunch();
    const snapshot = await deleteTransaction(tx.id);
    await restoreTransaction(snapshot);
    expect(await countDeletedEntries()).toBe(0);
    expect(await listTransactions()).toHaveLength(1);
  });

  it('taking back a "Log again" never lands here', async () => {
    const tx = await lunch();
    await deleteTransaction(tx.id, { keep: false });
    expect(await countDeletedEntries()).toBe(0);
  });

  it('clears entries older than 30 days as the app opens', async () => {
    const tx = await lunch();
    await deleteTransaction(tx.id);
    await purgeExpiredDeletedEntries(mockTestDb, new Date(Date.now() + (KEEP_DAYS - 1) * 86_400_000));
    expect(await countDeletedEntries()).toBe(1);
    await purgeExpiredDeletedEntries(mockTestDb, new Date(Date.now() + (KEEP_DAYS + 1) * 86_400_000));
    expect(await countDeletedEntries()).toBe(0);
  });

  it('won’t restore an entry whose account is gone, and says why', async () => {
    const tx = await lunch();
    await deleteTransaction(tx.id);
    await mockTestDb.runAsync('DELETE FROM accounts WHERE id = ?', [bank]);
    const [entry] = await listDeletedEntries();
    expect(entry.blockedReason).toBe('Its account no longer exists');
    await expect(restoreDeletedEntry(tx.id)).rejects.toThrow('account no longer exists');
    expect(await listTransactions()).toHaveLength(0);
    expect(await countDeletedEntries()).toBe(1);
  });

  it('counts as use of its account and category, so neither can be deleted from under it', async () => {
    const tx = await lunch();
    await deleteTransaction(tx.id);
    await expect(deleteCategory(food)).rejects.toThrow('Recently deleted uses this category');
    await expect(deleteAccount(bank)).rejects.toThrow('Recently deleted uses this account');
    expect(await getAccountTransactionCount(bank)).toBe(1);
    await emptyDeletedEntries();
    await deleteCategory(food);
    await deleteAccount(bank);
  });

  it('restores an entry already stranded under another account and category, and only one that fits', async () => {
    const tx = await lunch();
    await deleteTransaction(tx.id);
    await mockTestDb.runAsync('DELETE FROM accounts WHERE id = ?', [bank]);
    await mockTestDb.runAsync('DELETE FROM categories WHERE id = ?', [food]);
    const wallet = (await createAccount({ name: 'Wallet', type: 'wallet', currency: 'INR' })).id;
    const pay = (await createCategory({ name: 'Pay', kind: 'income' })).id;
    const snacks = (await createCategory({ name: 'Snacks', kind: 'expense' })).id;
    const now = new Date();
    expect((await listDeletedEntries())[0].needs).toEqual({
      account: true,
      toAccount: false,
      category: true,
    });
    await expect(restoreDeletedEntry(tx.id, now, { accountId: wallet })).rejects.toThrow(
      'category no longer'
    );
    await expect(restoreDeletedEntry(tx.id, now, { accountId: wallet, categoryId: pay })).rejects.toThrow(
      'spending category'
    );
    await restoreDeletedEntry(tx.id, now, { accountId: wallet, categoryId: snacks });
    expect((await listTransactions())[0]).toMatchObject({
      id: tx.id,
      accountId: wallet,
      categoryId: snacks,
      amountMinor: 18_000,
      note: 'Lunch',
    });
  });

  it('puts a transfer back only between two different accounts in one currency', async () => {
    const add = async (name: string, currency = 'INR') =>
      (await createAccount({ name, type: 'wallet', currency })).id;
    const [gone, wallet, usd] = [await add('Gone'), await add('Wallet'), await add('Wise', 'USD')];
    const move = await createTransaction({
      type: 'transfer',
      accountId: bank,
      toAccountId: gone,
      amountMinor: 500,
      date: '2026-09-26',
    });
    await deleteTransaction(move.id);
    await mockTestDb.runAsync('DELETE FROM accounts WHERE id = ?', [gone]);
    const to = (toAccountId: string) => restoreDeletedEntry(move.id, new Date(), { toAccountId });
    await expect(to(bank)).rejects.toThrow('two different accounts');
    await expect(to(usd)).rejects.toThrow('same currency');
    // What is still there is never replaced, whatever is passed.
    await restoreDeletedEntry(move.id, new Date(), { accountId: usd, toAccountId: wallet });
    expect((await listTransactions())[0]).toMatchObject({ accountId: bank, toAccountId: wallet });
    await expect(to(wallet)).rejects.toThrow('no longer in Recently deleted');
  });

  it('can be emptied for good', async () => {
    await deleteTransaction((await lunch()).id);
    await deleteTransaction((await lunch()).id);
    await emptyDeletedEntries();
    expect(await countDeletedEntries()).toBe(0);
  });

  it('is left out of backups, and a restore clears it', async () => {
    const keepMe = await lunch();
    const gone = await lunch();
    await deleteTransaction(gone.id);
    const snapshot = await buildBackupSnapshot();
    expect(Object.keys(snapshot.tables)).not.toContain('deleted_entries');
    expect(await countDeletedEntries()).toBe(1);
    await restoreFromSnapshot(snapshot);
    expect(await countDeletedEntries()).toBe(0);
    expect((await listTransactions()).map((t) => t.id)).toEqual([keepMe.id]);
  });

  it('restoring one part of a deleted split brings the whole payment back', async () => {
    const travel = (await createCategory({ name: 'Travel', kind: 'expense' })).id;
    const splitId = await saveSplit({
      accountId: bank,
      date: '2026-09-26',
      parts: [
        { categoryId: food, amountMinor: 60_000 },
        { categoryId: travel, amountMinor: 40_000 },
      ],
    });
    await deleteSplit(splitId);
    const [first] = await listDeletedEntries();
    await restoreDeletedEntry(first.id);
    const back = await listTransactions();
    expect(back).toHaveLength(2);
    expect(back.every((t) => t.splitId === splitId)).toBe(true);
    expect(await countDeletedEntries()).toBe(0);
  });

  it('counts days left down from 30, never below 1', () => {
    const now = new Date('2026-09-27T12:00:00Z');
    expect(daysLeftOf('2026-09-27T12:00:00Z', now)).toBe(30);
    expect(daysLeftOf('2026-09-20T12:00:00Z', now)).toBe(23);
    expect(daysLeftOf('2026-08-01T12:00:00Z', now)).toBe(1);
  });
});
