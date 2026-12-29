/**
 * An investment's kind and funding account, and the rule marker on entries a recurring rule posts: validated on
 * save, kept or cleared on edit, added to older databases, and carried through a backup.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  ...jest.requireActual('@/db/client'),
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));
jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { runMigrations } from '@/db/client';
import { createAccount, updateAccount, listAccounts } from '@/db/accounts';
import { createCategory, createTransaction, listTransactions } from '@/db/ledger';
import { createRecurringRule, runDueRecurringRules } from '@/db/recurring';
import { buildBackupSnapshot, restoreFromSnapshot, BACKUP_FORMAT_VERSION } from '@/lib/backup';

let bank: string;
let card: string;
let usd: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  bank = (await createAccount({ name: 'HDFC', type: 'bank', currency: 'INR' })).id;
  card = (await createAccount({ name: 'Card', type: 'credit_card', currency: 'INR' })).id;
  usd = (await createAccount({ name: 'Wise', type: 'bank', currency: 'USD' })).id;
});

const find = async (id: string) => (await listAccounts(true)).find((a) => a.id === id)!;

describe('investment kind and funding account', () => {
  it('saves both on a tracked savings account and reads them back', async () => {
    const fund = await createAccount({
      name: 'Nifty 50',
      type: 'savings',
      tracked: true,
      investmentKind: 'mutual_fund',
      fundingAccountId: bank,
    });
    const read = await find(fund.id);
    expect(read.investment?.kind).toBe('mutual_fund');
    expect(read.investment?.fundingAccountId).toBe(bank);
  });

  it('ignores both on an account that is not tracked', async () => {
    const plain = await createAccount({
      name: 'Rainy day',
      type: 'savings',
      investmentKind: 'gold',
      fundingAccountId: bank,
    });
    expect((await find(plain.id)).investment).toBeUndefined();
    const row = await mockTestDb.getFirstAsync<{
      investment_kind: string | null;
      funding_account_id: string | null;
    }>('SELECT investment_kind, funding_account_id FROM accounts WHERE id = ?', [plain.id]);
    expect(row).toEqual({ investment_kind: null, funding_account_id: null });
  });

  it('refuses a funding account that is a card, another currency, or an unknown id', async () => {
    const base = { name: 'X', type: 'savings' as const, tracked: true };
    await expect(createAccount({ ...base, fundingAccountId: card })).rejects.toThrow('bank, cash or wallet');
    await expect(createAccount({ ...base, fundingAccountId: usd })).rejects.toThrow(
      'same as this investment'
    );
    await expect(createAccount({ ...base, fundingAccountId: 'nope' })).rejects.toThrow('no longer exists');
    await expect(createAccount({ ...base, investmentKind: 'crypto' as never })).rejects.toThrow('valid kind');
  });

  it('refuses an investment as its own or another investment’s funding', async () => {
    const a = await createAccount({ name: 'A', type: 'savings', tracked: true });
    const b = await createAccount({ name: 'B', type: 'savings', tracked: true, fundingAccountId: bank });
    await expect(
      updateAccount(a.id, { name: 'A', type: 'savings', openingBalanceMinor: 0, fundingAccountId: a.id })
    ).rejects.toThrow('from itself');
    await expect(
      updateAccount(a.id, { name: 'A', type: 'savings', openingBalanceMinor: 0, fundingAccountId: b.id })
    ).rejects.toThrow('bank, cash or wallet');
  });

  it('keeps them on an edit that leaves them out, changes them when given, and clears them when untracked', async () => {
    const fund = await createAccount({
      name: 'Gold',
      type: 'savings',
      tracked: true,
      investmentKind: 'gold',
      fundingAccountId: bank,
    });
    const keep = { name: 'Gold', type: 'savings' as const, openingBalanceMinor: 0 };
    await updateAccount(fund.id, keep);
    expect((await find(fund.id)).investment).toMatchObject({ kind: 'gold', fundingAccountId: bank });
    await updateAccount(fund.id, { ...keep, investmentKind: 'stocks', fundingAccountId: null });
    expect((await find(fund.id)).investment).toMatchObject({ kind: 'stocks', fundingAccountId: null });
    await updateAccount(fund.id, { ...keep, tracked: false });
    const row = await mockTestDb.getFirstAsync<{ investment_kind: string | null }>(
      'SELECT investment_kind FROM accounts WHERE id = ?',
      [fund.id]
    );
    expect(row?.investment_kind).toBeNull();
  });

  it('drops the funding link when that account becomes a card, and one left by an older version on the next save', async () => {
    const turned = await createAccount({ name: 'Turned', type: 'bank' });
    const fund = await createAccount({
      name: 'F',
      type: 'savings',
      tracked: true,
      investmentKind: 'gold',
      fundingAccountId: turned.id,
    });
    await updateAccount(turned.id, { name: 'Turned', type: 'credit_card', openingBalanceMinor: 0 });
    expect((await find(fund.id)).investment?.fundingAccountId).toBeNull();

    await mockTestDb.runAsync('UPDATE accounts SET funding_account_id = ? WHERE id = ?', [card, fund.id]);
    await updateAccount(fund.id, {
      name: 'F2',
      type: 'savings',
      openingBalanceMinor: 0,
      fundingAccountId: card,
    });
    expect(await find(fund.id)).toMatchObject({
      name: 'F2',
      investment: { kind: 'gold', fundingAccountId: null },
    });
  });

  it('refuses a maturity date that is not a real day', async () => {
    await expect(
      createAccount({ name: 'FD', type: 'savings', tracked: true, maturityDate: '2027-02-30' })
    ).rejects.toThrow('valid date');
  });

  it('clears the funding link when that account is deleted', async () => {
    const temp = await createAccount({ name: 'Temp', type: 'bank' });
    const fund = await createAccount({
      name: 'F',
      type: 'savings',
      tracked: true,
      fundingAccountId: temp.id,
    });
    await mockTestDb.runAsync('DELETE FROM accounts WHERE id = ?', [temp.id]);
    expect((await find(fund.id)).investment?.fundingAccountId).toBeNull();
  });
});

describe('the rule marker', () => {
  it('is set on an entry a recurring rule posts and empty on one made by hand', async () => {
    const fund = await createAccount({ name: 'SIP fund', type: 'savings', tracked: true });
    const cat = (await createCategory({ name: 'Misc', kind: 'expense' })).id;
    const rule = await createRecurringRule({
      type: 'transfer',
      accountId: bank,
      toAccountId: fund.id,
      amountMinor: 500000,
      note: 'SIP',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-03-05',
    });
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: cat,
      amountMinor: 100,
      date: '2026-03-06',
    });
    await runDueRecurringRules('2026-03-10');
    const all = await listTransactions({});
    const posted = all.find((t) => t.toAccountId === fund.id)!;
    expect(posted.ruleId).toBe(rule.id);
    expect(all.find((t) => t.type === 'expense')!.ruleId).toBeNull();
  });
});

describe('older installs and backups', () => {
  it('adds the new columns to a database made before them, and is safe to run twice', async () => {
    const db = createRealDataTestDb();
    await db.execAsync(CREATE_TABLES_SQL);
    // Today's tables without the columns that came later: what an older install holds.
    for (const [table, column] of [
      ['accounts', 'investment_kind'],
      ['accounts', 'funding_account_id'],
      ['transactions', 'rule_id'],
    ])
      await db.execAsync(`ALTER TABLE ${table} DROP COLUMN ${column}`);
    await db.runAsync("INSERT INTO accounts (id, name, type) VALUES ('old', 'Old bank', 'bank')");
    const cols = async (table: string) =>
      (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name);
    expect(await cols('transactions')).not.toContain('rule_id');
    await runMigrations(db);
    const once = [await cols('accounts'), await cols('transactions')];
    expect(once[0]).toEqual(expect.arrayContaining(['investment_kind', 'funding_account_id']));
    expect(once[1]).toContain('rule_id');
    // Without its stamp every step runs again, as on a restored older backup.
    await db.runAsync("DELETE FROM settings WHERE key = 'repairs_version'");
    await runMigrations(db);
    expect([await cols('accounts'), await cols('transactions')]).toEqual(once);
    expect(await db.getAllAsync('SELECT id, name FROM accounts')).toEqual([{ id: 'old', name: 'Old bank' }]);
  });

  it('round-trips the links and the marker through the current backup format', async () => {
    expect(BACKUP_FORMAT_VERSION).toBe(8);
    const snapshot = await buildBackupSnapshot();
    expect(snapshot.formatVersion).toBe(8);
    const linked = async () => {
      const fund = (await listAccounts(true)).find((a) => a.name === 'Nifty 50')!;
      const posted = (await listTransactions({})).filter((t) => t.ruleId).map((t) => [t.id, t.ruleId]);
      return { kind: fund.investment?.kind, from: fund.investment?.fundingAccountId, posted };
    };
    const before = await linked();
    expect(before).toEqual({ kind: 'mutual_fund', from: bank, posted: [expect.any(Array)] });
    await mockTestDb.runAsync('UPDATE accounts SET investment_kind = NULL, funding_account_id = NULL');
    await mockTestDb.runAsync('UPDATE transactions SET rule_id = NULL');
    await restoreFromSnapshot(snapshot);
    expect(await linked()).toEqual(before);
  });

  it('restores an older backup that has none of the new fields', async () => {
    const snapshot = await buildBackupSnapshot();
    const old = {
      ...snapshot,
      formatVersion: 4,
      tables: {
        ...snapshot.tables,
        accounts: snapshot.tables.accounts.map(
          ({ investment_kind: _k, funding_account_id: _f, ...rest }) => rest
        ),
        transactions: snapshot.tables.transactions.map(({ rule_id: _r, ...rest }) => rest),
      },
    };
    const result = await restoreFromSnapshot(old);
    expect(result.skippedColumns).toEqual([]);
    expect((await listAccounts(true)).every((a) => !a.investment?.kind)).toBe(true);
  });
});
