/**
 * Restore safety copy (real SQLite, failable in-memory fs): undo round-trips both ways; an unsaved copy
 * blocks the restore unless "restore anyway", and a failed restore keeps the previous copy untouched.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

// In-memory files: name → contents. `mockFs.failWrite` / `failMove` simulate a full disk.
const mockFs = {
  files: new Map<string, string>(),
  truncate: false,
  failWrite: false,
  failMove: false,
  unreadable: '',
};
jest.mock('expo-file-system', () => {
  class File {
    name: string;
    constructor(_dir: unknown, name: string) {
      this.name = name;
    }
    get exists() {
      return mockFs.files.has(this.name);
    }
    create() {
      if (mockFs.files.has(this.name)) throw new Error('already exists');
      mockFs.files.set(this.name, '');
    }
    write(content: string) {
      if (mockFs.failWrite) throw new Error('No space left on device');
      mockFs.files.set(this.name, mockFs.truncate ? '{' : content);
    }
    async text() {
      if (this.name === mockFs.unreadable) throw new Error('Recovery copy is temporarily unreadable');
      const v = mockFs.files.get(this.name);
      if (v == null) throw new Error('missing');
      return v;
    }
    delete() {
      mockFs.files.delete(this.name);
    }
    async move(dest: File, opts?: { overwrite?: boolean }) {
      if (mockFs.failMove) throw new Error('move failed');
      if (mockFs.files.has(dest.name) && !opts?.overwrite) throw new Error('exists');
      mockFs.files.set(dest.name, mockFs.files.get(this.name)!);
      mockFs.files.delete(this.name);
    }
  }
  return { File, Paths: { document: 'documents' } };
});

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, listTransactions } from '@/db/ledger';
import { buildBackupSnapshot, BackupSnapshot, RESTORE_RECOVERY_KEY } from './backup';
import {
  keepCopyBeforeLoanRounding,
  restoreKeepingSafetyCopy,
  undoLastRestore,
  getSafetyCopyInfo,
  SafetyCopyError,
} from './safetyCopy';

const notes = async () => (await listTransactions()).map((t) => t.note).sort();

describe('restore safety copy', () => {
  let otherPhone: BackupSnapshot;

  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
    const bank = (
      await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 })
    ).id;
    const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
    // "Another backup": taken with just one transaction in it…
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 1000,
      date: '2026-09-01',
      note: 'Old lunch',
    });
    otherPhone = await buildBackupSnapshot();
    // …then today's data grows past it.
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 2000,
      date: '2026-09-20',
      note: 'Today dinner',
    });
  });

  beforeEach(() => {
    mockFs.truncate = false;
    mockFs.failWrite = false;
    mockFs.failMove = false;
    mockFs.unreadable = '';
  });

  it('has no safety copy before any restore', async () => {
    mockFs.files.clear();
    expect(await getSafetyCopyInfo()).toBeNull();
  });

  it('brings Recently deleted back with an undone restore', async () => {
    await mockTestDb.runAsync('INSERT INTO deleted_entries (id, snapshot, deleted_at) VALUES (?, ?, ?)', [
      'gone',
      '{}',
      '2026-09-20T10:00:00.000Z',
    ]);
    const ids = async () =>
      (await mockTestDb.getAllAsync<{ id: string }>('SELECT id FROM deleted_entries')).map((row) => row.id);
    await restoreKeepingSafetyCopy(otherPhone);
    expect(await ids()).toEqual([]);
    await undoLastRestore();
    expect(await ids()).toEqual(['gone']);
    await mockTestDb.runAsync('DELETE FROM deleted_entries');
  });

  it('keeps a copy of the current data, restores, and undo puts the original back exactly', async () => {
    expect(await notes()).toEqual(['Old lunch', 'Today dinner']);
    const before = await buildBackupSnapshot();

    const result = await restoreKeepingSafetyCopy(otherPhone);
    expect(result.undoAvailable).toBe(true);
    expect(await notes()).toEqual(['Old lunch']);
    expect(await getSafetyCopyInfo()).toMatchObject({ transactions: 2, accounts: 1 });

    await undoLastRestore();
    expect(await notes()).toEqual(['Old lunch', 'Today dinner']);
    const after = await buildBackupSnapshot();
    for (const table of ['accounts', 'categories', 'transactions']) {
      expect(after.tables[table]).toEqual(before.tables[table]);
    }
  });

  it('undo can itself be undone — neither version is ever lost', async () => {
    // After the previous test the copy holds the restored (one-transaction) state.
    expect(await getSafetyCopyInfo()).toMatchObject({ transactions: 1 });
    await undoLastRestore();
    expect(await notes()).toEqual(['Old lunch']);
    await undoLastRestore();
    expect(await notes()).toEqual(['Old lunch', 'Today dinner']);
  });

  it('if the copy can’t be saved, nothing is replaced and the existing copy is untouched', async () => {
    const copyBefore = await getSafetyCopyInfo();
    mockFs.failWrite = true;
    await expect(restoreKeepingSafetyCopy(otherPhone)).rejects.toBeInstanceOf(SafetyCopyError);
    expect(await notes()).toEqual(['Old lunch', 'Today dinner']);
    expect(await getSafetyCopyInfo()).toEqual(copyBefore);
    expect(mockFs.files.has('yume-safety-copy.pending.json')).toBe(false);
  });

  it('"restore anyway" goes ahead without a new copy, keeping the older one but not offering it as its undo', async () => {
    const copyBefore = await getSafetyCopyInfo();
    expect(copyBefore).not.toBeNull();
    mockFs.failWrite = true;
    const result = await restoreKeepingSafetyCopy(otherPhone, { withoutCopy: true });
    // The older copy is from before an earlier restore, not this one.
    expect(result.undoAvailable).toBe(false);
    expect(await notes()).toEqual(['Old lunch']);
    expect(await getSafetyCopyInfo()).toEqual(copyBefore);
    mockFs.truncate = false;
    mockFs.failWrite = false;
    await undoLastRestore(); // back to where the older copy points
  });

  it('a restore that fails (damaged file) keeps both the data and the previous safety copy', async () => {
    const dataBefore = await notes();
    const copyBefore = await getSafetyCopyInfo();
    const damaged = JSON.parse(JSON.stringify(otherPhone));
    damaged.tables.accounts = []; // transactions now point at a missing account
    await expect(restoreKeepingSafetyCopy(damaged)).rejects.toThrow('Nothing was changed');
    expect(await notes()).toEqual(dataBefore);
    expect(await getSafetyCopyInfo()).toEqual(copyBefore);
    expect(mockFs.files.has('yume-safety-copy.pending.json')).toBe(false);
  });

  it('can undo a committed restore even when moving the pending recovery copy failed', async () => {
    const dataBefore = await notes();
    mockFs.failMove = true;
    const result = await restoreKeepingSafetyCopy({
      ...otherPhone,
      tables: {
        ...otherPhone.tables,
        settings: [...otherPhone.tables.settings, { key: RESTORE_RECOVERY_KEY, value: 'another phone' }],
      },
    });
    expect(result.undoAvailable).toBe(true);
    expect(await notes()).toEqual(['Old lunch']);
    expect(
      (await buildBackupSnapshot()).tables.settings.some((row) => row.key === RESTORE_RECOVERY_KEY)
    ).toBe(false);
    expect(mockFs.files.has('yume-safety-copy.pending.json')).toBe(true);
    expect(await getSafetyCopyInfo()).toMatchObject({ transactions: dataBefore.length });
    await undoLastRestore();
    expect(await notes()).toEqual(dataBefore);
    expect(mockFs.files.has('yume-safety-copy.pending.json')).toBe(false);
    expect(mockFs.files.has('yume-safety-copy.alternate.pending.json')).toBe(true);
    expect(await getSafetyCopyInfo()).toMatchObject({ transactions: 1 });
  });

  it('a corrupt safety copy file reads as none, and undo says so', async () => {
    mockFs.files.clear();
    await mockTestDb.runAsync('DELETE FROM settings WHERE key=?', [RESTORE_RECOVERY_KEY]);
    mockFs.files.set('yume-safety-copy.json', '{not json');
    expect(await getSafetyCopyInfo()).toBeNull();
    await expect(undoLastRestore()).rejects.toThrow('no earlier data');
  });

  it('keeps a committed pending copy when its file is temporarily unreadable', async () => {
    const before = await notes();
    mockFs.failMove = true;
    await restoreKeepingSafetyCopy(otherPhone);
    mockFs.unreadable = 'yume-safety-copy.pending.json';
    await expect(restoreKeepingSafetyCopy(otherPhone)).rejects.toBeInstanceOf(SafetyCopyError);
    expect(await notes()).toEqual(['Old lunch']);
    const pending = mockFs.files.get('yume-safety-copy.pending.json');
    const replacement = {
      ...otherPhone,
      tables: {
        ...otherPhone.tables,
        transactions: otherPhone.tables.transactions.map((row) => ({ ...row, note: 'Restored anyway' })),
      },
    };
    await expect(restoreKeepingSafetyCopy(replacement, { withoutCopy: true })).resolves.toMatchObject({
      undoAvailable: false,
    });
    expect(await notes()).toEqual(['Restored anyway']);
    expect(mockFs.files.get('yume-safety-copy.pending.json')).toBe(pending);
    mockFs.unreadable = '';
    await undoLastRestore();
    expect(await notes()).toEqual(before);
  });

  it('withholds an older promoted copy from the preview and Undo when the committed copy is unreadable', async () => {
    await restoreKeepingSafetyCopy(otherPhone);
    expect(mockFs.files.has('yume-safety-copy.json')).toBe(true);
    mockFs.failMove = true;
    await restoreKeepingSafetyCopy(otherPhone);
    mockFs.unreadable = 'yume-safety-copy.pending.json';

    await expect(getSafetyCopyInfo()).rejects.toThrow('temporarily unreadable');
    await expect(undoLastRestore()).rejects.toThrow('temporarily unreadable');
    expect(await notes()).toEqual(['Old lunch']);
  });

  it('commits a restore and keeps Undo available without toggling foreign key enforcement', async () => {
    const before = await notes();
    const exec = mockTestDb.execAsync.bind(mockTestDb);
    const restorePragma = jest.spyOn(mockTestDb, 'execAsync').mockImplementation(async (sql) => {
      if (sql === 'PRAGMA foreign_keys = ON;') throw new Error('Post-commit database operation failed');
      return exec(sql);
    });
    try {
      await expect(restoreKeepingSafetyCopy(otherPhone)).resolves.toMatchObject({ undoAvailable: true });
      expect(await mockTestDb.getFirstAsync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
      expect(await mockTestDb.getFirstAsync('PRAGMA defer_foreign_keys')).toEqual({ defer_foreign_keys: 0 });
      await undoLastRestore();
      expect(await notes()).toEqual(before);
    } finally {
      restorePragma.mockRestore();
    }
  });

  it('puts back a legacy cross-currency ledger through Undo while rejecting it as an import', async () => {
    const from = otherPhone.tables.accounts[0].id;
    const to = (await createAccount({ type: 'cash', name: 'Legacy USD cash', currency: 'USD' })).id;
    await mockTestDb.runAsync(
      "INSERT INTO transactions (id, type, account_id, to_account_id, amount_minor, date) VALUES ('legacy-transfer', 'transfer', ?, ?, 5500, '2026-09-12')",
      [from, to]
    );
    const legacy = await buildBackupSnapshot();
    await expect(restoreKeepingSafetyCopy(legacy)).rejects.toThrow(/different currencies/);
    await expect(restoreKeepingSafetyCopy(otherPhone)).resolves.toMatchObject({ undoAvailable: true });
    expect((await listTransactions()).some((entry) => entry.id === 'legacy-transfer')).toBe(false);
    await undoLastRestore();
    expect((await listTransactions()).find((entry) => entry.id === 'legacy-transfer')).toMatchObject({
      accountId: from,
      toAccountId: to,
      amountMinor: 5500,
    });
  });

  it('uses the committed alternate slot even when the leftover first slot is unreadable', async () => {
    const firstSlot = 'yume-safety-copy.pending.json';
    mockFs.failMove = true;
    await restoreKeepingSafetyCopy(otherPhone);
    const leftover = mockFs.files.get(firstSlot)!;
    const replacement = {
      ...otherPhone,
      tables: {
        ...otherPhone.tables,
        transactions: otherPhone.tables.transactions.map((row) => ({ ...row, note: 'New ledger' })),
      },
    };
    await restoreKeepingSafetyCopy(replacement);
    mockFs.files.set(firstSlot, leftover);
    mockFs.unreadable = firstSlot;
    expect(await getSafetyCopyInfo()).toMatchObject({ transactions: 1 });
    // The alternate is readable, but Undo must verify its own new copy in the first slot.
    await expect(undoLastRestore()).rejects.toThrow('temporarily unreadable');
    expect(await notes()).toEqual(['New ledger']);
    expect(await getSafetyCopyInfo()).toMatchObject({ transactions: 1 });
    mockFs.unreadable = '';
    await undoLastRestore();
    expect(await notes()).toEqual(['Old lunch']);
  });

  it('refuses to use an older copy when the matching pending file is truncated', async () => {
    mockFs.files.clear();
    await restoreKeepingSafetyCopy(otherPhone);
    mockFs.failMove = true;
    await restoreKeepingSafetyCopy(otherPhone);
    mockFs.files.set('yume-safety-copy.pending.json', '{');
    await expect(getSafetyCopyInfo()).rejects.toThrow('missing or damaged');
    await expect(undoLastRestore()).rejects.toThrow('missing or damaged');
  });
  it('checks private writes before replacing data or the prior loan copy', async () => {
    mockFs.files.clear();
    const before = await notes();
    await keepCopyBeforeLoanRounding();
    const previous = mockFs.files.get('yume-before-loan-rounding.json');
    expect(previous).toBeTruthy();
    mockFs.truncate = true;
    await expect(restoreKeepingSafetyCopy(otherPhone)).rejects.toThrow('verified');
    await expect(keepCopyBeforeLoanRounding()).rejects.toThrow('verified');
    expect(mockFs.files.get('yume-before-loan-rounding.json')).toBe(previous);
    expect(await notes()).toEqual(before);
  });
});
