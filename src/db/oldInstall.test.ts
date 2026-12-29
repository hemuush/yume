/**
 * An install from before a column was added must still open: CREATE_TABLES_SQL runs on every launch, before the columns
 * are added, so nothing in it may name one of them for a table that is already there.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { runMigrations } from '@/db/client';

/** Every column the start-up adds to older installs. */
const ADDED = [
  ...readFileSync(join(__dirname, 'client.ts'), 'utf8').matchAll(
    /ensureColumn\(\s*db,\s*'(\w+)',\s*'(\w+)'/g
  ),
].map(([, table, column]) => ({ table, column }));

/** The tables as they were before any of those columns, and without the indexes. */
function oldestTables(): string {
  const sql = CREATE_TABLES_SQL.replace(/--.*$/gm, '');
  return [...sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\);/g)]
    .map(([, table, body]) => {
      const added = ADDED.filter((a) => a.table === table).map((a) => a.column);
      const lines = body
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !added.includes(line.split(' ')[0]))
        .filter((line) => !line.startsWith('CHECK (reserve_account'));
      return `CREATE TABLE ${table} (${lines.join('\n').replace(/,$/, '')});`;
    })
    .join('\n');
}

it('opens an install from before every added column, with its entries, and ends with today’s tables and indexes', async () => {
  expect(ADDED.length).toBeGreaterThan(30);
  const old = createRealDataTestDb();
  await old.execAsync(oldestTables());
  await old.execAsync(`
    INSERT INTO accounts (id, name, type, opening_balance_minor) VALUES ('b', 'Bank', 'bank', 1000);
    INSERT INTO categories (id, name, kind) VALUES ('c', 'Food', 'expense');
    INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date) VALUES ('t', 'expense', 'b', 'c', 250, '2026-01-02');
  `);
  // As initDb does.
  await old.execAsync(CREATE_TABLES_SQL);
  await old.withTransactionAsync((tx) => runMigrations(tx));

  const fresh = createRealDataTestDb();
  await fresh.execAsync(CREATE_TABLES_SQL);
  await fresh.withTransactionAsync((tx) => runMigrations(tx));
  const shape = `SELECT m.type || ':' || m.name || ':' || COALESCE(c.name, '') AS part
    FROM sqlite_master m LEFT JOIN pragma_table_info(m.name) c ORDER BY 1`;
  expect(await old.getAllAsync(shape)).toEqual(await fresh.getAllAsync(shape));
  expect(await old.getAllAsync('SELECT id, amount_minor, loan_id, is_refund FROM transactions')).toEqual([
    { id: 't', amount_minor: 250, loan_id: null, is_refund: 0 },
  ]);
});

it('finds the entry behind an instalment without reading every entry', async () => {
  const db = createRealDataTestDb();
  await db.execAsync(CREATE_TABLES_SQL);
  const plan = await db.getAllAsync<{ detail: string }>(
    'EXPLAIN QUERY PLAN UPDATE transactions SET loan_payment_id = NULL WHERE loan_payment_id = ?',
    ['p']
  );
  expect(plan.map((step) => step.detail).join()).toContain('idx_transactions_loan_payment');
});
