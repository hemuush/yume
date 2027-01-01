import { goalColorAt, goalIconFor } from '@/lib/goalLook';
import { FLAG_SYSTEM_CATEGORIES_SQL } from '@/db/systemCategories';
import * as SQLite from 'expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import { CREATE_TABLES_SQL } from './schema';
import { BUILT_IN_ICON_UPGRADES, DEFAULT_CATEGORIES } from '@/constants/categories';
import { newId } from '@/lib/id';
import type { AppDb, SqlParam } from './dbTypes';
import { primeCurrencyCache } from './currencyCache';
import { BACKFILL_LOAN_TX_KIND_SQL } from './loanTxKind';
import { addMonthsToIsoDate } from '@/lib/date';
import { purgeExpiredDeletedEntries } from './deletedRetention';
import { bumpDataVersion, trackDataVersion } from './dataVersion';
import { repairTrackedRefundLabels } from './refundLabels';

const DB_NAME = 'yume.db';
const LEGACY_DB_NAME = 'flynse.db';

/** Copy an older install before opening the new name. Failure preserves the original and blocks startup. */
export async function migrateDbFilename(): Promise<void> {
  const sqliteDir = new Directory(Paths.document, 'SQLite');
  if (!sqliteDir.exists) return;
  const legacyMain = new File(sqliteDir, LEGACY_DB_NAME);
  const newMain = new File(sqliteDir, DB_NAME);
  if (!legacyMain.exists || newMain.exists) return;
  const copied: File[] = [];
  try {
    // Main is the completion marker: never create it before its write-ahead log is in place.
    for (const suffix of ['-wal', '-shm', '-journal', '']) {
      const source = new File(sqliteDir, `${LEGACY_DB_NAME}${suffix}`);
      if (!source.exists) continue;
      const target = new File(sqliteDir, `${DB_NAME}${suffix}`);
      if (target.exists) target.delete();
      copied.push(target);
      await source.copy(target);
    }
  } catch (error) {
    for (const file of copied.reverse()) {
      try {
        if (file.exists) file.delete();
      } catch {
        /* Retried before the next copy. */
      }
    }
    console.warn('Existing database upgrade failed:', error);
    throw new Error(
      'Your existing data couldn’t be upgraded. The original database is kept; free some storage and try again.'
    );
  }
}

export type { AppDb, SqlParam };

// The in-flight (or resolved) db setup — see getDb(). Cached as a promise so
// concurrent first callers share one setup run.
let dbSetup: Promise<AppDb> | null = null;

/** Wraps a raw expo-sqlite connection with zero queuing — used both as the transaction `tx` handle and during one-time startup setup, before any screen exists to race against. */
function toAppDb(raw: SQLite.SQLiteDatabase): AppDb {
  const self: AppDb = {
    getFirstAsync: (sql, params = []) => raw.getFirstAsync(sql, params),
    getAllAsync: (sql, params = []) => raw.getAllAsync(sql, params),
    runAsync: async (sql, params = []) => {
      await raw.runAsync(sql, params);
    },
    execAsync: (sql) => raw.execAsync(sql),
    withTransactionAsync: (task) => raw.withTransactionAsync(() => task(self)),
    exclusiveAsync: (task) => task(self),
  };
  return self;
}

/**
 * expo-sqlite races concurrent calls (silent wrong/empty results), so every method is queued, one in flight.
 * Nested calls in a transaction must use its raw `tx`; a depth counter can't tell them from unrelated calls.
 */
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task);
  queue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

/** Runs a write and moves the data version on, whether it succeeded or not (a failed one may still have changed something). */
function writing<T>(task: () => Promise<T>): Promise<T> {
  return task().finally(bumpDataVersion);
}

function serializeDb(raw: SQLite.SQLiteDatabase): AppDb {
  const rawDb = toAppDb(raw);
  trackDataVersion();
  return {
    getFirstAsync: (sql, params) => serialize(() => rawDb.getFirstAsync(sql, params)),
    getAllAsync: (sql, params) => serialize(() => rawDb.getAllAsync(sql, params)),
    runAsync: (sql, params, options) =>
      serialize(() =>
        options?.invalidateReaders === false
          ? rawDb.runAsync(sql, params)
          : writing(() => rawDb.runAsync(sql, params))
      ),
    execAsync: (sql) => serialize(() => writing(() => rawDb.execAsync(sql))),
    withTransactionAsync: (task) => serialize(() => writing(() => rawDb.withTransactionAsync(task))),
    // Counted as a write unless the caller says it only reads, so a read doesn't reload every screen's data.
    exclusiveAsync: (task, options) =>
      serialize(() => (options?.readOnly ? task(rawDb) : writing(() => task(rawDb)))),
  };
}

/**
 * CREATE TABLE IF NOT EXISTS skips existing tables, so a newly added column never reaches upgraded installs;
 * this adds the column if missing. Returns true only when it was just added (never on a fresh install, which has it from
 * CREATE_TABLES_SQL), so callers can run a one-time backfill exactly once.
 */
async function ensureColumn(db: AppDb, table: string, column: string, ddl: string): Promise<boolean> {
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (cols.some((c) => c.name === column)) return false;
  await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  return true;
}

// Remaps old saturated seed colours (Tailwind-style hues) to the pastel band for earlier installs;
// matches name + kind + exact old colour, so recoloured or user-made categories stay untouched. Idempotent.
const LEGACY_CATEGORY_COLOR_REMAP: { name: string; kind: 'income' | 'expense'; from: string; to: string }[] =
  [
    { name: 'Salary', kind: 'income', from: '#22C55E', to: '#7FE0A8' },
    { name: 'Business', kind: 'income', from: '#16A34A', to: '#8FE8C8' },
    { name: 'Interest & Dividends', kind: 'income', from: '#15803D', to: '#C5E0A0' },
    { name: 'Gifts Received', kind: 'income', from: '#4ADE80', to: '#FFEA9E' },
    { name: 'Other Income', kind: 'income', from: '#86EFAC', to: '#A8D8FF' },
    { name: 'Loan Repayment', kind: 'income', from: '#0F766E', to: '#8FE0DC' },
    { name: 'Friends & Family', kind: 'income', from: '#65A30D', to: '#D8B8FF' },
    { name: 'Food & Dining', kind: 'expense', from: '#F97316', to: '#FF9E7D' },
    { name: 'Groceries', kind: 'expense', from: '#EA580C', to: '#FFC24D' },
    { name: 'Rent', kind: 'expense', from: '#DC2626', to: '#FF8FA3' },
    { name: 'Utilities', kind: 'expense', from: '#B91C1C', to: '#8FE0F0' },
    { name: 'Transport', kind: 'expense', from: '#0EA5E9', to: '#8FCBFF' },
    { name: 'Fuel', kind: 'expense', from: '#0284C7', to: '#A8B8FF' },
    { name: 'Health & Medical', kind: 'expense', from: '#E11D48', to: '#FFA8CE' },
    { name: 'Shopping', kind: 'expense', from: '#A855F7', to: '#C9B8FF' },
    { name: 'Entertainment', kind: 'expense', from: '#8B5CF6', to: '#FFD84D' },
    { name: 'Education', kind: 'expense', from: '#6366F1', to: '#A8D8FF' },
    { name: 'Subscriptions', kind: 'expense', from: '#4F46E5', to: '#8FE8C8' },
    { name: 'Insurance', kind: 'expense', from: '#334155', to: '#E0C29A' },
    { name: 'Loan EMI', kind: 'expense', from: '#78350F', to: '#E0A8C9' },
    { name: 'Credit Card Payment', kind: 'expense', from: '#92400E', to: '#C5E0A0' },
    { name: 'Investments', kind: 'expense', from: '#0D9488', to: '#8FE0DC' },
    { name: 'Savings Deposit', kind: 'expense', from: '#0F766E', to: '#7FE0A8' },
    { name: 'Gifts & Donations', kind: 'expense', from: '#DB2777', to: '#FFEA9E' },
    { name: 'Travel', kind: 'expense', from: '#0891B2', to: '#8FE0F0' },
    { name: 'Fees & Charges', kind: 'expense', from: '#57534E', to: '#E0C29A' },
    { name: 'Friends & Family', kind: 'expense', from: '#65A30D', to: '#D8B8FF' },
    { name: 'Miscellaneous', kind: 'expense', from: '#71717A', to: '#A8D8FF' },
  ];

async function upgradeBuiltInCategoryIcons(db: AppDb): Promise<void> {
  for (const u of BUILT_IN_ICON_UPGRADES) {
    await db.runAsync('UPDATE categories SET icon = ? WHERE name = ? AND kind = ? AND icon = ?', [
      u.to,
      u.name,
      u.kind,
      u.from,
    ]);
  }
}

async function remapLegacyCategoryColors(db: AppDb): Promise<void> {
  for (const r of LEGACY_CATEGORY_COLOR_REMAP) {
    await db.runAsync('UPDATE categories SET color = ? WHERE name = ? AND kind = ? AND color = ?', [
      r.to,
      r.name,
      r.kind,
      r.from,
    ]);
  }
}

/**
 * Run-once ordered steps for changes unsafe to repeat (copying values, dropping/rebuilding tables);
 * each `version` is +1, kept in PRAGMA user_version. Repeat-safe changes go in applyIdempotentMigrations.
 */
export interface VersionedMigration {
  version: number;
  run: (db: AppDb) => Promise<void>;
}
export const MIGRATIONS: readonly VersionedMigration[] = [];

/** The highest version in MIGRATIONS, or 1 (the pre-versioning baseline) while it is empty. */
const latestSchemaVersion = (steps: readonly VersionedMigration[]): number =>
  Math.max(1, ...steps.map((m) => m.version));

/**
 * Exported for tests; runs once in initDb's transaction so a failed step rolls back with its version stamp.
 * A database already past this build's version (newer app's file) is left alone: never lowered, no re-runs.
 */
export async function runMigrations(
  db: AppDb,
  steps: readonly VersionedMigration[] = MIGRATIONS
): Promise<void> {
  await applyRepairsOnce(db);

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const stored = row?.user_version ?? 0;
  for (const step of [...steps].sort((a, b) => a.version - b.version)) {
    if (step.version > stored) await step.run(db);
  }
  const latest = latestSchemaVersion(steps);
  if (latest > stored) await db.execAsync(`PRAGMA user_version = ${latest}`);
}

/**
 * Bump whenever applyIdempotentMigrations changes. A database stamped with this number skips those ~40 steps, which
 * otherwise ran at every launch (tens of ms on a phone) before any screen could read. The stamp lives in the
 * file's settings; backups leave it out and a restore clears it, so restored data is repaired on the next launch.
 */
export const REPAIRS_VERSION = 7;

async function applyRepairsOnce(db: AppDb): Promise<void> {
  const hasSettings = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'settings'"
  );
  const stamp = hasSettings
    ? await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'repairs_version'")
    : null;
  if (stamp?.value === String(REPAIRS_VERSION)) return;
  await applyIdempotentMigrations(db);
  if (hasSettings)
    await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('repairs_version', ?)", [
      String(REPAIRS_VERSION),
    ]);
}

/** Goals made before tiles had an icon and a colour get one each, in the order they were made; a chosen one is kept. */
async function giveGoalsALook(db: AppDb): Promise<void> {
  const goals = await db.getAllAsync<{ id: string; name: string; icon: string | null; color: string | null }>(
    `SELECT id, name, icon, color FROM savings_goals g
     WHERE NOT EXISTS (SELECT 1 FROM wishlist_items w WHERE w.goal_id = g.id) ORDER BY created_at, id`
  );
  for (const [seat, g] of goals.entries()) {
    if (g.icon && g.color) continue;
    await db.runAsync('UPDATE savings_goals SET icon = ?, color = ? WHERE id = ?', [
      g.icon ?? goalIconFor(g.name),
      g.color ?? goalColorAt(seat),
      g.id,
    ]);
  }
}

async function applyIdempotentMigrations(db: AppDb): Promise<void> {
  await ensureColumn(db, 'accounts', 'tracked', 'tracked INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(
    db,
    'accounts',
    'investment_kind',
    `investment_kind TEXT CHECK (investment_kind IN ('mutual_fund','stocks','gold','fixed_deposit','ppf_epf','other'))`
  );
  await ensureColumn(
    db,
    'accounts',
    'funding_account_id',
    'funding_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL'
  );
  await ensureColumn(db, 'accounts', 'min_due_bp', 'min_due_bp INTEGER');
  await ensureColumn(db, 'accounts', 'min_due_floor_minor', 'min_due_floor_minor INTEGER');
  await ensureColumn(db, 'accounts', 'units', 'units REAL');
  await ensureColumn(db, 'accounts', 'maturity_date', 'maturity_date TEXT');
  await ensureColumn(db, 'accounts', 'invested_since', 'invested_since TEXT');
  // Null on values saved before it, which keep counting their whole day (see valuationSql).
  await ensureColumn(db, 'account_valuations', 'saved_at', 'saved_at TEXT');
  await ensureColumn(db, 'refund_expectations', 'planned_minor', 'planned_minor INTEGER');
  await ensureColumn(db, 'transactions', 'rule_id', 'rule_id TEXT');
  await ensureColumn(db, 'loans', 'rate_type', `rate_type TEXT NOT NULL DEFAULT 'fixed'`);
  await ensureColumn(db, 'loans', 'person_id', `person_id TEXT REFERENCES people(id) ON DELETE SET NULL`);
  await ensureColumn(db, 'transactions', 'loan_id', `loan_id TEXT REFERENCES loans(id) ON DELETE CASCADE`);
  // Here and not in CREATE_TABLES_SQL, which runs first: on an install from before loan_id it stopped Yume from opening.
  await db.execAsync('CREATE INDEX IF NOT EXISTS idx_transactions_loan ON transactions(loan_id)');
  await ensureColumn(db, 'loans', 'asset_label', `asset_label TEXT`);
  await ensureColumn(db, 'loans', 'asset_value_minor', `asset_value_minor INTEGER`);
  const addedIsSensitive = await ensureColumn(
    db,
    'categories',
    'is_sensitive',
    `is_sensitive INTEGER NOT NULL DEFAULT 0`
  );
  await ensureColumn(db, 'categories', 'is_system', `is_system INTEGER NOT NULL DEFAULT 0`);
  await db.runAsync(FLAG_SYSTEM_CATEGORIES_SQL);
  await remapLegacyCategoryColors(db);
  await upgradeBuiltInCategoryIcons(db);

  if (addedIsSensitive) {
    // One-time backfill: the two built-ins this feature needs start flagged on upgrade, as on a fresh
    // install (ledger.ts seedDefaultCategories); custom or renamed ones stay unflagged until opted in.
    await db.runAsync(
      `UPDATE categories SET is_sensitive = 1 WHERE name IN ('Savings Deposit', 'Investments')`
    );
  }

  // Fresh installs get "Friends & Family" from seedDefaultCategoriesIfEmpty (only when empty; leave that).
  // Upgrades add it here, one kind at a time, so a same-named category of one kind isn't duplicated.
  const categoryCount = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM categories');
  if ((categoryCount?.count ?? 0) > 0) {
    for (const kind of ['income', 'expense'] as const) {
      const existing = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM categories WHERE name = ? AND kind = ?',
        ['Friends & Family', kind]
      );
      if (!existing) {
        const def = DEFAULT_CATEGORIES.find((c) => c.name === 'Friends & Family' && c.kind === kind)!;
        await db.runAsync(
          `INSERT INTO categories (id, name, kind, parent_id, icon, color, sort_order, is_sensitive, is_system) VALUES (?, ?, ?, NULL, ?, ?, ?, 0, ?)`,
          [newId(), def.name, def.kind, def.icon, def.color, def.sortOrder, def.system ? 1 : 0]
        );
      }
    }
  }

  await ensureColumn(db, 'savings_goals', 'note_to_self', `note_to_self TEXT`);
  await ensureColumn(db, 'savings_goals', 'letter_revealed', `letter_revealed INTEGER NOT NULL DEFAULT 0`);
  await ensureColumn(db, 'savings_goals', 'track_account', `track_account INTEGER NOT NULL DEFAULT 0`);
  await ensureColumn(db, 'savings_goals', 'reserve_account', `reserve_account INTEGER NOT NULL DEFAULT 0`);
  await ensureColumn(
    db,
    'savings_goals',
    'reserved_amount_minor',
    `reserved_amount_minor INTEGER NOT NULL DEFAULT 0`
  );
  await ensureColumn(db, 'savings_goals', 'icon', `icon TEXT`);
  await ensureColumn(db, 'savings_goals', 'color', `color TEXT`);
  await giveGoalsALook(db);
  // Null on existing rules, not backfilled from next_run_date: a drifted rule (31st → 3rd) would lock in
  // the drifted day, and null already falls back to that day at run time (see runDueRecurringRules).
  await ensureColumn(db, 'recurring_rules', 'anchor_day', `anchor_day INTEGER`);
  await ensureColumn(
    db,
    'recurring_rules',
    'posting_mode',
    `posting_mode TEXT NOT NULL DEFAULT 'automatic' CHECK (posting_mode IN ('automatic','confirm'))`
  );
  await ensureColumn(
    db,
    'recurring_rules',
    'next_amount_minor',
    `next_amount_minor INTEGER CHECK (next_amount_minor > 0)`
  );
  await ensureColumn(db, 'recurring_rules', 'scheduled_date', `scheduled_date TEXT`);
  await ensureColumn(db, 'recurring_rules', 'held_date', `held_date TEXT`);
  await ensureColumn(db, 'recurring_rules', 'held_entry_id', `held_entry_id TEXT`);

  await ensureColumn(
    db,
    'transactions',
    'loan_tx_kind',
    `loan_tx_kind TEXT CHECK (loan_tx_kind IN ('disbursement','fee','prepayment','prepayment_charge'))`
  );
  await db.runAsync(BACKFILL_LOAN_TX_KIND_SQL);
  await ensureColumn(db, 'budgets', 'moved_minor', 'moved_minor INTEGER NOT NULL DEFAULT 0');

  // Split payments: parts share a split_id.
  await ensureColumn(db, 'transactions', 'split_id', 'split_id TEXT');
  await db.execAsync('CREATE INDEX IF NOT EXISTS idx_transactions_split ON transactions(split_id)');

  // Refunds: money back that lowers a category's spending (db/spendSql.ts).
  await ensureColumn(db, 'transactions', 'is_refund', 'is_refund INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'transactions', 'day_rank', 'day_rank INTEGER');
  await repairTrackedRefundLabels(db);

  // Covering indexes for the reads every screen makes (here, not in CREATE_TABLES_SQL, since is_refund only
  // exists on older installs once the line above has run). Each holds every column its queries touch, so
  // SQLite answers from the index alone instead of looking up each entry's row:
  // - by date: Tidy up's "same entry twice" grouping (in this column order, so it walks the index instead of
  //   sorting the whole ledger) and every date-range total (month summaries, carry-in, trends).
  await db.execAsync(
    `CREATE INDEX IF NOT EXISTS idx_transactions_repeat
       ON transactions(date, amount_minor, type, account_id, category_id, to_account_id, is_refund)`
  );
  // - by account: every account's balance (listAccounts), from both sides of a transfer.
  await db.execAsync(
    'CREATE INDEX IF NOT EXISTS idx_transactions_account_flow ON transactions(account_id, type, amount_minor, date)'
  );
  await db.execAsync(
    'CREATE INDEX IF NOT EXISTS idx_transactions_to_account_flow ON transactions(to_account_id, amount_minor, date)'
  );

  await repairLoanDueDates(db);

  // Archiving a category now pauses its recurring entries; this pauses the ones archived before it did.
  await db.runAsync(
    `UPDATE recurring_rules SET active = 0
     WHERE active = 1 AND category_id IN (
       SELECT c.id FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
       WHERE c.archived = 1 OR p.archived = 1
     )`
  );

  // One value update per account per day (addValuation already upserts). An install that raced its way to two
  // keeps the newest; the unique index then makes a second one impossible. Not in CREATE_TABLES_SQL, which
  // runs first and would fail on an install that still has a duplicate.
  await db.runAsync(
    `DELETE FROM account_valuations WHERE rowid NOT IN (
       SELECT MAX(rowid) FROM account_valuations GROUP BY account_id, date
     )`
  );
  await db.execAsync(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_account_valuations_unique_day ON account_valuations(account_id, date)'
  );
  // The accent themes are gone (one theme, light and dark): their saved choice means nothing any more. A database that
  // has no settings table yet has nothing to clear.
  const settings = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'settings'"
  );
  if (settings) {
    await db.runAsync("DELETE FROM settings WHERE key IN ('theme_id', 'accent_color', 'theme_app_icon')");
  }
}

/**
 * Old month math overflowed missing days (Jan 31 + 1 month = Mar 3), misdating pending installments of loans
 * due 29–31. Rewrites pending ones to #1 + (n − 1) months, clamped; paid kept. Idempotent; no-op for 1–28.
 */
async function repairLoanDueDates(db: AppDb): Promise<void> {
  const rows = await db.getAllAsync<{
    id: string;
    installment_number: number;
    due_date: string;
    anchor: string;
    start_date: string;
    second: string | null;
  }>(
    `SELECT lp.id AS id, lp.installment_number AS installment_number, lp.due_date AS due_date,
            anchor_row.due_date AS anchor, l.start_date AS start_date, second_row.due_date AS second
     FROM loan_payments lp
     JOIN loans l ON l.id = lp.loan_id
     JOIN loan_payments anchor_row ON anchor_row.loan_id = lp.loan_id AND anchor_row.installment_number = 1
     LEFT JOIN loan_payments second_row ON second_row.loan_id = lp.loan_id AND second_row.installment_number = 2
     WHERE lp.status = 'pending' AND CAST(substr(anchor_row.due_date, 9, 2) AS INTEGER) > 28`
  );
  for (const row of rows) {
    // A running loan's dates count from its start, which keeps its own day past a clamped first one (as scheduleAnchor).
    const fromStart =
      row.anchor === addMonthsToIsoDate(row.start_date, 1) &&
      row.second === addMonthsToIsoDate(row.start_date, 2);
    const expected = fromStart
      ? addMonthsToIsoDate(row.start_date, row.installment_number)
      : addMonthsToIsoDate(row.anchor, row.installment_number - 1);
    if (expected !== row.due_date) {
      await db.runAsync('UPDATE loan_payments SET due_date = ? WHERE id = ?', [expected, row.id]);
    }
  }
}

/**
 * Resolves to the one shared db handle, running first-launch setup (file move, tables, columns, seeds) once.
 * The in-flight promise is cached so concurrent first calls can't double-seed; failure clears it for retry.
 */
export function getDb(): Promise<AppDb> {
  if (!dbSetup) {
    dbSetup = initDb().catch((e) => {
      dbSetup = null;
      throw e;
    });
  }
  return dbSetup;
}

async function initDb(): Promise<AppDb> {
  await migrateDbFilename();
  const raw = await SQLite.openDatabaseAsync(DB_NAME);
  const unqueued = toAppDb(raw);
  await unqueued.execAsync('PRAGMA foreign_keys = ON;');
  // The home-screen widget and the app can both hold this file open; wait a few seconds for the other's write instead of failing at once with "database is locked".
  await unqueued.execAsync('PRAGMA busy_timeout = 5000;');
  await unqueued.execAsync(CREATE_TABLES_SQL);
  // One transaction for the whole batch: a failure partway rolls every migration back instead of leaving an
  // install half-migrated (column added, backfill never run — ensureColumn wouldn't retry).
  await unqueued.withTransactionAsync((tx) => runMigrations(tx));
  await seedDefaultCategoriesIfEmpty(unqueued);
  // Recently deleted keeps entries for 30 days; anything older goes as the app opens.
  await purgeExpiredDeletedEntries(unqueued);

  const currencyRow = await unqueued.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'default_currency'"
  );
  primeCurrencyCache(currencyRow?.value ?? null);

  // Setup above runs once, before any screen can call getDb(), so nothing needs serializing yet;
  // every call after this goes through the queue.
  return serializeDb(raw);
}

async function seedDefaultCategoriesIfEmpty(db: AppDb) {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM categories');
  if (row && row.count > 0) return;

  await db.withTransactionAsync(async (tx) => {
    for (const cat of DEFAULT_CATEGORIES) {
      await tx.runAsync(
        `INSERT INTO categories (id, name, kind, parent_id, icon, color, sort_order, is_sensitive, is_system)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId(),
          cat.name,
          cat.kind,
          null,
          cat.icon,
          cat.color,
          cat.sortOrder,
          cat.sensitive ? 1 : 0,
          cat.system ? 1 : 0,
        ]
      );
    }
  });
}
