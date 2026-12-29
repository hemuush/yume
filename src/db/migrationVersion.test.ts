/**
 * Schema versioning on real SQLite: an unversioned DB is stamped, steps run once and in order, a failing step
 * leaves nothing half-applied (one transaction, as in initDb), and a newer app's DB is never touched.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { runMigrations, MIGRATIONS, VersionedMigration } from '@/db/client';

async function freshDb() {
  const db = createRealDataTestDb();
  await db.execAsync(CREATE_TABLES_SQL);
  return db;
}

const versionOf = async (db: Awaited<ReturnType<typeof freshDb>>) =>
  (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version;

describe('schema versioning', () => {
  it('has no numbered steps yet, so the baseline is version 1', () => {
    expect(MIGRATIONS).toHaveLength(0);
  });

  it('stamps an unversioned database with the baseline and stays there on every later launch', async () => {
    const db = await freshDb();
    expect(await versionOf(db)).toBe(0);
    await runMigrations(db);
    expect(await versionOf(db)).toBe(1);
    await runMigrations(db);
    expect(await versionOf(db)).toBe(1);
  });

  it('gives an older install’s budgets the moved amount, at zero, and keeps their limits', async () => {
    const db = await freshDb();
    await db.execAsync('ALTER TABLE budgets DROP COLUMN moved_minor');
    await db.execAsync(
      `INSERT INTO categories (id, name, kind, icon, color) VALUES ('food', 'Food', 'expense', 'food', '#FF9E7D')`
    );
    await db.execAsync(
      `INSERT INTO budgets (id, category_id, period_month, limit_amount_minor) VALUES ('b', 'food', '2026-12', 600000)`
    );
    await db.execAsync(`INSERT OR REPLACE INTO settings (key, value) VALUES ('repairs_version', '2')`);
    await runMigrations(db);
    expect(await db.getFirstAsync('SELECT limit_amount_minor, moved_minor FROM budgets')).toEqual({
      limit_amount_minor: 600000,
      moved_minor: 0,
    });
  });

  it('adds the saved time to an older install’s value updates, empty', async () => {
    const db = await freshDb();
    await db.execAsync('ALTER TABLE account_valuations DROP COLUMN saved_at');
    await db.execAsync(
      `INSERT INTO accounts (id, name, type, tracked) VALUES ('f', 'Fund', 'savings', 1);
       INSERT INTO account_valuations (id, account_id, date, value_minor) VALUES ('v', 'f', '2026-12-01', 500)`
    );
    await db.execAsync(`INSERT OR REPLACE INTO settings (key, value) VALUES ('repairs_version', '5')`);
    await runMigrations(db);
    expect(await db.getFirstAsync('SELECT value_minor, saved_at FROM account_valuations')).toEqual({
      value_minor: 500,
      saved_at: null,
    });
  });

  it('gives an older install’s goals an icon and a colour each, and leaves wishes without', async () => {
    const db = await freshDb();
    await db.execAsync('ALTER TABLE savings_goals DROP COLUMN icon');
    await db.execAsync('ALTER TABLE savings_goals DROP COLUMN color');
    await db.execAsync(
      `INSERT INTO savings_goals (id, name, target_amount_minor, created_at) VALUES
        ('b', 'New laptop', 100, '2026-02-01 00:00:00'), ('a', 'Goa trip', 100, '2026-01-01 00:00:00'),
        ('w', 'Lamp', 100, '2026-01-15 00:00:00')`
    );
    await db.execAsync(`INSERT INTO wishlist_items (goal_id, priority) VALUES ('w', 'normal')`);
    await db.execAsync(`INSERT OR REPLACE INTO settings (key, value) VALUES ('repairs_version', '4')`);
    await runMigrations(db);
    expect(await db.getAllAsync('SELECT id, icon, color FROM savings_goals ORDER BY id')).toEqual([
      { id: 'a', icon: 'palm-tree', color: '#FFA8CE' },
      { id: 'b', icon: 'laptop', color: '#8FCBFF' },
      { id: 'w', icon: null, color: null },
    ]);
  });

  it('runs each numbered step once, in version order, and records the highest', async () => {
    const db = await freshDb();
    const ran: number[] = [];
    const steps: VersionedMigration[] = [
      { version: 3, run: async () => void ran.push(3) },
      { version: 2, run: async () => void ran.push(2) },
    ];
    await runMigrations(db, steps);
    expect(ran).toEqual([2, 3]);
    expect(await versionOf(db)).toBe(3);

    await runMigrations(db, steps);
    expect(ran).toEqual([2, 3]);
  });

  it('runs only the steps newer than what the database already has', async () => {
    const db = await freshDb();
    await db.execAsync('PRAGMA user_version = 2');
    const ran: number[] = [];
    await runMigrations(db, [
      { version: 2, run: async () => void ran.push(2) },
      { version: 3, run: async () => void ran.push(3) },
    ]);
    expect(ran).toEqual([3]);
    expect(await versionOf(db)).toBe(3);
  });

  it('rolls a failing step back with its version stamp when run inside a transaction', async () => {
    const db = await freshDb();
    const failing: VersionedMigration[] = [
      {
        version: 2,
        run: async (tx) => {
          await tx.execAsync('CREATE TABLE half_done (id INTEGER)');
          throw new Error('step failed');
        },
      },
    ];
    await expect(db.withTransactionAsync((tx) => runMigrations(tx, failing))).rejects.toThrow('step failed');
    expect(await versionOf(db)).toBe(0);
    const table = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE name = 'half_done'");
    expect(table).toBeNull();
  });

  it('never lowers the version of a database written by a newer app, and does not re-run anything', async () => {
    const db = await freshDb();
    await db.execAsync('PRAGMA user_version = 7');
    const run = jest.fn(async () => {});
    await runMigrations(db, [{ version: 4, run }]);
    expect(run).not.toHaveBeenCalled();
    expect(await versionOf(db)).toBe(7);
  });
});

describe('built-in category icons', () => {
  const insert = (
    db: Awaited<ReturnType<typeof freshDb>>,
    id: string,
    name: string,
    kind: string,
    icon: string
  ) =>
    db.runAsync(
      "INSERT INTO categories (id, name, kind, icon, color, sort_order) VALUES (?, ?, ?, ?, '#8FCBFF', 0)",
      [id, name, kind, icon]
    );
  const iconOf = async (db: Awaited<ReturnType<typeof freshDb>>, id: string) =>
    (await db.getFirstAsync<{ icon: string }>('SELECT icon FROM categories WHERE id = ?', [id]))?.icon;

  it('moves a built-in that still has its old picture to the better one, and leaves a changed or own category alone', async () => {
    const db = await freshDb();
    await insert(db, 'emi', 'Loan EMI', 'expense', 'credit-card');
    await insert(db, 'card', 'Credit Card Payment', 'expense', 'credit-card');
    await insert(db, 'changed', 'Subscriptions', 'expense', 'netflix'); // the person chose their own
    await insert(db, 'mine', 'My cards', 'expense', 'credit-card'); // not a built-in
    await runMigrations(db);
    expect(await iconOf(db, 'emi')).toBe('bank-transfer');
    expect(await iconOf(db, 'card')).toBe('credit-card-check');
    expect(await iconOf(db, 'changed')).toBe('netflix');
    expect(await iconOf(db, 'mine')).toBe('credit-card');
    // Repaired again (a restored older backup carries no stamp), nothing moves twice.
    await db.runAsync("DELETE FROM settings WHERE key = 'repairs_version'");
    await runMigrations(db);
    expect(await iconOf(db, 'emi')).toBe('bank-transfer');
    expect(await iconOf(db, 'card')).toBe('credit-card-check');
    expect(await iconOf(db, 'mine')).toBe('credit-card');
  });
});
