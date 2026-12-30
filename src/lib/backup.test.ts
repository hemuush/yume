/**
 * restoreFromSnapshot on a real SQLite engine: a valid snapshot round-trips with nothing skipped; keys that
 * aren't real columns are dropped and named in `skippedColumns` so a partial restore is never silent.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { buildBackupSnapshot, restoreFromSnapshot, BACKUP_FORMAT_VERSION } from '@/lib/backup';
import { createAccount, createCategory, createTransaction, listTransactions } from '@/db/ledger';

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
});

describe('restoreFromSnapshot', () => {
  it('round-trips a real snapshot with nothing skipped', async () => {
    const account = await createAccount({
      name: 'Bank',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 0,
    });
    const cat = await createCategory({ name: 'Food', kind: 'expense' });
    await createTransaction({
      type: 'expense',
      accountId: account.id,
      categoryId: cat.id,
      amountMinor: 12300,
      date: '2026-02-01',
    });

    const snapshot = await buildBackupSnapshot();
    const result = await restoreFromSnapshot(snapshot);

    expect(result.skippedColumns).toEqual([]);
    const txs = await listTransactions({ limit: 100 });
    expect(txs).toHaveLength(1);
    expect(txs[0].amountMinor).toBe(12300);
  });

  it('rejects cross-currency transfers before replacing the ledger', async () => {
    const bank = await createAccount({ name: 'Transfer bank', type: 'bank', currency: 'INR' });
    const cash = await createAccount({ name: 'Transfer cash', type: 'cash', currency: 'INR' });
    const transfer = await createTransaction({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: cash.id,
      amountMinor: 500,
      date: '2026-02-01',
    });
    try {
      const snapshot = await buildBackupSnapshot();
      snapshot.tables.accounts.find((account) => account.id === cash.id)!.currency = 'USD';
      await expect(restoreFromSnapshot(snapshot)).rejects.toThrow(/transfer between different currencies/);
      expect(await listTransactions({ limit: 100 })).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: transfer.id })])
      );
    } finally {
      await mockTestDb.runAsync('DELETE FROM transactions WHERE id = ?', [transfer.id]);
    }
  });

  it('restores every real column but reports keys that are not columns', async () => {
    const base = await buildBackupSnapshot();
    const snapshot = {
      ...base,
      formatVersion: BACKUP_FORMAT_VERSION,
      tables: {
        ...base.tables,
        transactions: base.tables.transactions.map((t: any) => ({
          ...t,
          legacy_notes_field: 'dropped by a schema change',
          another_ghost: 1,
        })),
      },
    };

    const result = await restoreFromSnapshot(snapshot);

    expect(result.skippedColumns).toEqual(['transactions.another_ghost', 'transactions.legacy_notes_field']);
    const txs = await listTransactions({ limit: 100 });
    expect(txs).toHaveLength(1);
    expect(txs[0].amountMinor).toBe(12300); // the real columns still came through
  });

  it('rejects a snapshot from a newer format version', async () => {
    const base = await buildBackupSnapshot();
    await expect(restoreFromSnapshot({ ...base, formatVersion: BACKUP_FORMAT_VERSION + 1 })).rejects.toThrow(
      /newer version/
    );
  });

  it('restores a file with two value updates for one account and day, keeping the later one', async () => {
    await mockTestDb.execAsync(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_account_valuations_unique_day ON account_valuations(account_id, date)'
    );
    const base = await buildBackupSnapshot();
    const accountId = (base.tables.accounts as any[])[0].id;
    const row = (id: string, value: number) => ({
      id,
      account_id: accountId,
      date: '2026-03-01',
      value_minor: value,
    });
    const snapshot = {
      ...base,
      tables: { ...base.tables, account_valuations: [row('first', 100), row('second', 200)] },
    };

    await restoreFromSnapshot(snapshot);

    const rows = await mockTestDb.getAllAsync<{ id: string; value_minor: number }>(
      'SELECT id, value_minor FROM account_valuations'
    );
    expect(rows).toEqual([{ id: 'second', value_minor: 200 }]);
  });

  it('names the tables an older backup has no section for, which the restore empties', async () => {
    await mockTestDb.runAsync("INSERT INTO people (id, name) VALUES ('p1', 'Asha')");
    const base = await buildBackupSnapshot();
    const { people: _people, person_ledger_entries: _ledger, ...older } = base.tables;

    const result = await restoreFromSnapshot({ ...base, tables: older });

    expect(result.emptiedTables).toEqual(['people']);
  });

  it('rejects a file whose amounts are not whole numbers, changing nothing', async () => {
    const base = await buildBackupSnapshot();
    const before = await listTransactions({ limit: 100 });
    const damaged = {
      ...base,
      tables: {
        ...base.tables,
        transactions: (base.tables.transactions as any[]).map((t) => ({ ...t, amount_minor: 'abc' })),
      },
    };

    await expect(restoreFromSnapshot(damaged)).rejects.toThrow(/isn’t a number/);
    expect(await listTransactions({ limit: 100 })).toHaveLength(before.length);
  });
});

it('keeps this phone’s widget privacy when restoring an older or less-private backup', async () => {
  await mockTestDb.runAsync(
    "INSERT INTO settings (key,value) VALUES ('hide_widget_values','1') ON CONFLICT(key) DO UPDATE SET value='1'"
  );
  const base = await buildBackupSnapshot();
  const snapshot = {
    ...base,
    tables: {
      ...base.tables,
      settings: (base.tables.settings as { key: string; value: string }[])
        .filter((row) => row.key !== 'hide_widget_values')
        .concat([{ key: 'hide_widget_values', value: '0' }]),
    },
  };
  await restoreFromSnapshot(snapshot);
  expect(await mockTestDb.getFirstAsync("SELECT value FROM settings WHERE key='hide_widget_values'")).toEqual(
    { value: '1' }
  );
});

it('keeps amounts hidden when restoring a backup made while they were shown', async () => {
  const setHidden = (value: string) =>
    mockTestDb.runAsync(
      "INSERT INTO settings (key,value) VALUES ('hide_sensitive_amounts',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      [value]
    );
  const hidden = () =>
    mockTestDb.getFirstAsync("SELECT value FROM settings WHERE key='hide_sensitive_amounts'");
  await setHidden('0');
  const shown = await buildBackupSnapshot();
  await setHidden('1');
  const kept = await buildBackupSnapshot();
  await restoreFromSnapshot(shown);
  expect(await hidden()).toEqual({ value: '1' });
  // A new phone, with no choice of its own, takes the backup's.
  await mockTestDb.runAsync("DELETE FROM settings WHERE key='hide_sensitive_amounts'");
  await restoreFromSnapshot(kept);
  expect(await hidden()).toEqual({ value: '1' });
});

it('rejects a file whose loan rate is text, changing nothing', async () => {
  const before = await buildBackupSnapshot();
  const loan = {
    id: 'l1',
    direction: 'borrowed',
    counterparty: 'Bank',
    principal_minor: 100000,
    interest_rate_annual_bp: '9% <b>',
    tenure_months: 12,
    start_date: '2026-01-01',
    emi_amount_minor: 9000,
    outstanding_principal_minor: 100000,
  };
  const snapshot = { ...before, tables: { ...before.tables, loans: [loan] } };
  await expect(restoreFromSnapshot(snapshot)).rejects.toThrow(/a figure in “loans” isn’t a number/);
  expect((await buildBackupSnapshot()).tables).toEqual(before.tables);
});

it('excludes unfinished drafts from export and discards imported drafts during restore', async () => {
  await mockTestDb.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES ('entry_draft_v1', 'private unfinished draft')"
  );
  const snapshot = await buildBackupSnapshot();
  expect(snapshot.tables.settings.some((row) => row.key === 'entry_draft_v1')).toBe(false);
  snapshot.tables.settings.push({ key: 'entry_draft_v1', value: 'stale imported draft' });
  await restoreFromSnapshot(snapshot);
  expect(
    await mockTestDb.getFirstAsync("SELECT value FROM settings WHERE key = 'entry_draft_v1'")
  ).toBeNull();
});

it('never carries a phone’s start-up repairs stamp to another phone, in a backup or a restore', async () => {
  await mockTestDb.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES ('repairs_version', 'this-phone')"
  );
  const snapshot = await buildBackupSnapshot();
  expect(snapshot.tables.settings.some((row) => row.key === 'repairs_version')).toBe(false);
  // Backups made before the stamp was left out still carry a newer phone's.
  snapshot.tables.settings.push({ key: 'repairs_version', value: '999' });
  await restoreFromSnapshot(snapshot);
  expect(
    await mockTestDb.getFirstAsync("SELECT value FROM settings WHERE key = 'repairs_version'")
  ).toBeNull();
});

it('exports retryable alerts and ignores scheduling acceptance from another phone on restore', async () => {
  const alert = {
    id: 'alert',
    queuedAt: '2026-10-24T10:00:00Z',
    scheduledFor: '2026-10-24T14:30:00Z',
    scheduledNotificationId: 'yume-2026-10-24-evening',
  };
  await mockTestDb.runAsync(
    "INSERT OR REPLACE INTO settings (key,value) VALUES ('notification_alert_queue',?)",
    [JSON.stringify([alert])]
  );
  await mockTestDb.runAsync(
    "INSERT OR REPLACE INTO settings (key,value) VALUES ('notification_scheduled_topics',?)",
    [JSON.stringify([{ key: 'local-topic', at: alert.scheduledFor }])]
  );
  const snapshot = await buildBackupSnapshot();
  expect(snapshot.tables.settings.find((row) => row.key === 'notification_alert_queue')?.value).not.toContain(
    'scheduledFor'
  );
  expect(snapshot.tables.settings.some((row) => row.key === 'notification_scheduled_topics')).toBe(false);
  const settings = snapshot.tables.settings.filter((row) => row.key !== 'notification_alert_queue');
  settings.push({ key: 'notification_alert_queue', value: JSON.stringify([alert]) });
  settings.push({
    key: 'notification_scheduled_topics',
    value: JSON.stringify([{ key: 'other-phone', at: alert.scheduledFor }]),
  });
  await restoreFromSnapshot({ ...snapshot, tables: { ...snapshot.tables, settings } });
  const queue = await mockTestDb.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key='notification_alert_queue'"
  );
  expect(queue?.value).not.toContain('scheduledFor');
  expect(queue?.value).not.toContain('scheduledNotificationId');
  const receipts = await mockTestDb.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key='notification_scheduled_topics'"
  );
  expect(receipts?.value).toContain('local-topic');
  expect(receipts?.value).not.toContain('other-phone');
});

it('leaves the source phone’s backup reminders and records behind', async () => {
  const snapshot = await buildBackupSnapshot();
  const settings = snapshot.tables.settings.filter((row) => !/backup|needs_you/.test(String(row.key)));
  settings.push(
    { key: 'backup_nudge_snoozed_until', value: '2099-01-01T00:00:00Z' },
    { key: 'last_off_phone_copy_at', value: '2026-01-01T00:00:00Z' },
    {
      key: 'needs_you_dismissed',
      value: JSON.stringify(['backup-none', 'backup-failed', 'budget-food-near']),
    }
  );
  await mockTestDb.runAsync("DELETE FROM settings WHERE key LIKE '%backup%'");
  await restoreFromSnapshot({ ...snapshot, tables: { ...snapshot.tables, settings } });
  const read = async (key: string) =>
    (await mockTestDb.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]))
      ?.value;
  expect(await read('backup_nudge_snoozed_until')).toBeUndefined();
  expect(await read('last_off_phone_copy_at')).toBeUndefined();
  expect(await read('needs_you_dismissed')).toBe('["budget-food-near"]');
});
