import { FLAG_SYSTEM_CATEGORIES_SQL } from '@/db/systemCategories';
import { validProductUrl } from './productLink';
import { ENTRY_DRAFT_KEY } from './entryDraft';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { getDb, type AppDb } from '@/db/client';
import { resetSettingsCache } from '@/db/settings';
import { isIsoDate } from './date';
import { normalizeCategoryIcon } from './categoryIcon';
import { BACKFILL_LOAN_TX_KIND_SQL } from '@/db/loanTxKind';
import { repairTrackedRefundLabels } from '@/db/refundLabels';

export const RESTORE_RECOVERY_KEY = 'restore_recovery_id';

/**
 * The start-up repairs stamp (db/client.ts) says what this phone's own tables have been through, never the backup's.
 * A newer phone's stamp on an older build would make the next update skip the columns it still has to add.
 */
const REPAIRS_KEY = 'repairs_version';

/**
 * Phone-owned settings: always the current phone's values, never the backup's. The folder URI is a storage
 * grant valid only on the install that made it, and the last-backup status describes this phone's backups.
 */
const DEVICE_BOUND_SETTINGS = [
  'local_backup_folder_uri',
  'last_local_backup_at',
  'last_local_backup_result',
  'last_off_phone_copy_at',
  // "Later" on the source phone's reminder must not silence a phone that has no backup of its own yet.
  'backup_nudge_snoozed_until',
  // Whether this phone has been asked for notification permission: a new phone must be asked again.
  'notification_permission_asked',
  // A different phone has not scheduled the source phone's reminder topics.
  'notification_scheduled_topics',
];

/**
 * Preferences where the phone's value wins if set, else the backup's returns: an older backup must not
 * flip the app lock or show hidden amounts again (which otherwise takes the phone's unlock), but a fresh
 * install/new phone should get the user's preference back.
 */
const CURRENT_WINS_SETTINGS = ['app_lock_enabled', 'hide_widget_values', 'hide_sensitive_amounts'];

const PHONE_SETTINGS = [...DEVICE_BOUND_SETTINGS, ...CURRENT_WINS_SETTINGS];

export const BACKUP_FORMAT_VERSION = 8;

/** Amounts the app adds up or works out itself, so they can pass the most one typed amount can be. */
const DERIVED_MINOR = new Set([
  'current_amount_minor',
  'balance_after_minor',
  'reserved_amount_minor',
  'moved_minor',
  // An instalment is principal plus interest, so a short loan's can be more than the loan.
  'emi_amount_minor',
  'old_emi_amount_minor',
  'new_emi_amount_minor',
]);
/** Releasing a goal's whole reservation records it as one step in its history. */
const isDerivedAmount = (table: string, column: string) =>
  DERIVED_MINOR.has(column) || (table === 'goal_activity' && column === 'amount_minor');

/** Plain numbers that aren't amounts. SQLite would store text here as it is, and every figure worked out from it is NaN. */
const NUMBER_COLUMNS = [
  'interest_rate_annual_bp',
  'old_rate_annual_bp',
  'new_rate_annual_bp',
  'min_due_bp',
  'tenure_months',
  'installment_number',
  'statement_day',
  'due_day',
  'anchor_day',
  'units',
];

const TABLES = [
  'accounts',
  'account_valuations',
  'balance_corrections',
  'categories',
  'loans',
  'loan_payments',
  'loan_rate_changes',
  'loan_changes',
  'transactions',
  'refund_expectations',
  'refund_receipts',
  'savings_goals',
  'goal_activity',
  'budgets',
  'recurring_rules',
  'annual_bill_goals',
  'wishlist_items',
  'wish_prices',
  'wish_preferences',
  'people',
  'person_ledger_entries',
  'settings',
] as const;

/** One table row in a backup: column name → its JSON value. */
type BackupRow = Record<string, string | number | boolean | null>;

/** A restored spending alert has not been accepted by this phone's scheduler yet. */
function withoutNotificationAcceptance(row: BackupRow): BackupRow {
  if (row.key !== 'notification_alert_queue' || typeof row.value !== 'string') return row;
  try {
    const parsed: unknown = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return row;
    return {
      ...row,
      value: JSON.stringify(
        parsed.map((item: unknown) => {
          if (!item || typeof item !== 'object') return item;
          const copy = { ...item } as Record<string, unknown>;
          delete copy.scheduledFor;
          delete copy.scheduledNotificationId;
          return copy;
        })
      ),
    };
  } catch {
    return row;
  }
}

/** Backup warnings put away on the phone the backup came from: this phone's backups are its own story. */
function withoutBackupDismissals(row: BackupRow): BackupRow {
  if (row.key !== 'needs_you_dismissed' || typeof row.value !== 'string') return row;
  try {
    const parsed: unknown = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return row;
    return {
      ...row,
      value: JSON.stringify(
        parsed.filter((key: unknown) => typeof key !== 'string' || !key.startsWith('backup-'))
      ),
    };
  } catch {
    return row;
  }
}

export interface DeletedRow {
  id: string;
  snapshot: string;
  deleted_at: string;
}

export interface BackupSnapshot {
  formatVersion: number;
  exportedAt: string;
  tables: Record<string, BackupRow[]>;
}

/** Serializes every table to a single JSON-safe object — the full source of truth for restore. */
export async function buildBackupSnapshot(): Promise<BackupSnapshot> {
  return buildBackupSnapshotOn(await getDb());
}

/**
 * buildBackupSnapshot on a handle the caller already holds, so it can run inside the caller's own exclusive
 * section (a nested exclusiveAsync on the exclusive handle runs directly; getDb() there would deadlock).
 */
export async function buildBackupSnapshotOn(db: AppDb): Promise<BackupSnapshot> {
  const tables: Record<string, BackupRow[]> = {};
  // One exclusive slot for all table reads: separate reads would let another screen's write land between them
  // (a loan created after `loans` but before `loan_payments`), leaving rows that point at missing parents.
  await db.exclusiveAsync(
    async (xdb) => {
      for (const table of TABLES) {
        tables[table] = await xdb.getAllAsync<BackupRow>(`SELECT * FROM ${table}`);
        if (table === 'settings')
          tables[table] = tables[table]
            .filter(
              (row) =>
                row.key !== ENTRY_DRAFT_KEY &&
                row.key !== 'notification_scheduled_topics' &&
                row.key !== REPAIRS_KEY &&
                row.key !== RESTORE_RECOVERY_KEY
            )
            .map(withoutNotificationAcceptance);
      }
    },
    { readOnly: true }
  );
  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  };
}

function isValidSnapshotShape(snapshot: unknown): snapshot is BackupSnapshot {
  const s = snapshot as Partial<BackupSnapshot> | null;
  return (
    !!s &&
    typeof s === 'object' &&
    Number.isSafeInteger(s.formatVersion) &&
    (s.formatVersion ?? 0) >= 1 &&
    typeof s.tables === 'object' &&
    s.tables !== null &&
    !Array.isArray(s.tables) &&
    Array.isArray(s.tables.transactions) &&
    Array.isArray(s.tables.accounts)
  );
}

function validateRows(snapshot: BackupSnapshot) {
  // A recorded EMI's entry is the instalment (see DERIVED_MINOR), so it can pass one typed amount's cap too.
  const paidEmis = new Set<unknown>();
  if (Array.isArray(snapshot.tables.loan_payments))
    for (const row of snapshot.tables.loan_payments)
      if (row?.transaction_id) paidEmis.add(row.transaction_id);
  // Every table's rows must be an array of plain objects before anything is deleted, so a malformed file is
  // rejected with current data untouched rather than failing halfway through the inserts.
  for (const table of TABLES) {
    const rows = snapshot.tables[table];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) {
      throw new Error(
        `This backup file is damaged (the “${table}” section isn’t readable). Nothing was changed.`
      );
    }
    // Money is whole minor units everywhere: text or a fraction there would be stored as-is (SQLite accepts
    // it) and quietly break every total later, so it's rejected now, before anything is touched.
    const dateColumns = [
      'date',
      'start_date',
      'due_date',
      'paid_date',
      'effective_date',
      'reminder_date',
      'target_date',
      'next_run_date',
      'scheduled_date',
      'held_date',
      'end_date',
      'invested_since',
      'maturity_date',
    ];
    for (const row of rows) {
      for (const column of dateColumns) {
        if (row[column] != null && !isIsoDate(row[column] as string)) {
          throw new Error(
            `This backup file is damaged (a date in “${table}” isn’t a valid date). Nothing was changed.`
          );
        }
      }
    }
    const badAmount = rows.some((r) =>
      Object.entries(r as Record<string, unknown>).some(
        ([key, value]) =>
          key.endsWith('_minor') &&
          value != null &&
          (!Number.isSafeInteger(value) ||
            // Totals and worked-out amounts may pass one entry's cap; every other amount is capped as in the app.
            (!isDerivedAmount(table, key) &&
              !(table === 'transactions' && paidEmis.has(r.id)) &&
              Math.abs(value as number) > MAX_AMOUNT_MINOR))
      )
    );
    const badNumber = rows.some((r) =>
      NUMBER_COLUMNS.some((column) => r[column] != null && typeof r[column] !== 'number')
    );
    if (badAmount || badNumber) {
      throw new Error(
        `This backup file is damaged (${badAmount ? 'an amount' : 'a figure'} in “${table}” isn’t a number). Nothing was changed.`
      );
    }
  }
}
function validateLinks(
  snapshot: BackupSnapshot,
  source: 'import' | 'safety-copy',
  recoverPurchases: boolean
) {
  const detached = new Set<BackupRow>();
  // Validate cross-record planner links before replacing any data, not just their foreign keys.
  const entriesById = new Map((snapshot.tables.transactions ?? []).map((row) => [row.id, row]));
  const accountsById = new Map((snapshot.tables.accounts ?? []).map((row) => [row.id, row]));
  const currency = snapshot.tables.settings?.find((s) => s.key === 'default_currency')?.value ?? 'INR';
  if (
    (snapshot.tables.savings_goals ?? []).some((row) => {
      const mode = row.reserve_account ?? 0;
      const reserved = row.reserved_amount_minor ?? 0;
      const linked = accountsById.get(row.linked_account_id);
      return (
        (mode !== 0 && mode !== 1) ||
        typeof reserved !== 'number' ||
        reserved < 0 ||
        (mode === 0 && reserved !== 0) ||
        (mode === 1 &&
          (!row.linked_account_id ||
            (row.track_account != null && row.track_account !== 0) ||
            !linked ||
            linked.type === 'credit_card' ||
            linked.tracked === 1 ||
            linked.currency !== currency))
      );
    })
  )
    throw new Error('This backup contains invalid goal reservations. Nothing was changed.');
  // Private recovery copies must be able to put back legacy transfers already on this device.
  if (source === 'import') {
    for (const rows of [snapshot.tables.transactions ?? [], snapshot.tables.recurring_rules ?? []]) {
      for (const row of rows) {
        if (row.type !== 'transfer') continue;
        const from = accountsById.get(row.account_id);
        const to = accountsById.get(row.to_account_id);
        if (from && to && (from.currency ?? 'INR') !== (to.currency ?? 'INR')) {
          throw new Error(
            'This backup contains a transfer between different currencies. Nothing was changed.'
          );
        }
      }
    }
  }
  const expectationsById = new Map((snapshot.tables.refund_expectations ?? []).map((row) => [row.id, row]));
  const personTransactions = new Set(
    (snapshot.tables.person_ledger_entries ?? []).map((row) => row.transaction_id)
  );
  const installmentTransactions = new Set(
    (snapshot.tables.loan_payments ?? []).map((row) => row.transaction_id)
  );
  const receivedByExpectation = new Map<unknown, number>();
  for (const expectation of snapshot.tables.refund_expectations ?? []) {
    const purchase = entriesById.get(expectation.transaction_id);
    if (
      !purchase ||
      purchase.type !== 'expense' ||
      purchase.loan_id ||
      purchase.loan_payment_id ||
      (source === 'import' && installmentTransactions.has(purchase.id)) ||
      personTransactions.has(purchase.id) ||
      !Number.isSafeInteger(expectation.expected_amount_minor) ||
      Number(expectation.expected_amount_minor) <= 0 ||
      Number(expectation.expected_amount_minor) > Number(purchase.amount_minor) ||
      (expectation.closed !== 0 && expectation.closed !== 1) ||
      (expectation.due_date && String(expectation.due_date) < String(purchase.date))
    )
      throw new Error('This backup contains an invalid expected refund. Nothing was changed.');
  }
  for (const receipt of snapshot.tables.refund_receipts ?? []) {
    const expectation = expectationsById.get(receipt.expectation_id);
    const purchase = expectation ? entriesById.get(expectation.transaction_id) : null;
    const entry = entriesById.get(receipt.transaction_id);
    if (
      !purchase ||
      !entry ||
      entry.type !== 'income' ||
      entry.is_refund !== 1 ||
      Number(entry.amount_minor) <= 0 ||
      entry.loan_id ||
      entry.loan_payment_id ||
      (source === 'import' && installmentTransactions.has(entry.id)) ||
      personTransactions.has(entry.id) ||
      entry.category_id !== purchase.category_id ||
      String(entry.date) < String(purchase.date) ||
      accountsById.get(entry.account_id)?.currency !== accountsById.get(purchase.account_id)?.currency ||
      (receipt.created_transaction !== 0 && receipt.created_transaction !== 1)
    )
      throw new Error('This backup contains an invalid refund receipt. Nothing was changed.');
    const received = (receivedByExpectation.get(receipt.expectation_id) ?? 0) + Number(entry.amount_minor);
    if (!Number.isSafeInteger(received) || received > Number(expectation!.expected_amount_minor))
      throw new Error('This backup contains an over-received refund. Nothing was changed.');
    receivedByExpectation.set(receipt.expectation_id, received);
  }
  // The schema doesn't bound a rule's interval; the app's forms need 1 or more. A 0 would repeat one date.
  for (const rule of snapshot.tables.recurring_rules ?? []) {
    if (
      rule.interval_count !== undefined &&
      (!Number.isSafeInteger(rule.interval_count) || Number(rule.interval_count) < 1)
    )
      throw new Error('This backup contains an invalid scheduled entry. Nothing was changed.');
  }
  const rulesById = new Map((snapshot.tables.recurring_rules ?? []).map((row) => [row.id, row]));
  const goalsById = new Map((snapshot.tables.savings_goals ?? []).map((row) => [row.id, row]));
  for (const activity of snapshot.tables.goal_activity ?? []) {
    if (
      !goalsById.has(activity.goal_id) ||
      !['manual', 'reservation', 'opening'].includes(String(activity.kind)) ||
      Number(activity.amount_minor) === 0 ||
      Number(activity.balance_after_minor) < 0 ||
      typeof activity.currency !== 'string' ||
      !/^[A-Z]{3}$/.test(activity.currency) ||
      typeof activity.created_at !== 'string' ||
      !Number.isFinite(Date.parse(activity.created_at))
    )
      throw new Error('This backup contains invalid goal history. Nothing was changed.');
  }
  const annualGoals = new Set(snapshot.tables.annual_bill_goals?.map((link) => link.goal_id));
  for (const item of snapshot.tables.wishlist_items ?? []) {
    const g = goalsById.get(item.goal_id);
    // Deleted purchases keep their link for Undo. Check only entries still in the ledger.
    const payment = entriesById.get(item.purchase_id);
    if (
      source === 'import' &&
      payment &&
      (payment.type !== 'expense' ||
        payment.split_id != null ||
        payment.loan_id != null ||
        payment.loan_payment_id != null ||
        installmentTransactions.has(payment.id) ||
        personTransactions.has(payment.id) ||
        !payment.category_id ||
        (accountsById.get(payment.account_id)?.currency ?? 'INR') !== currency)
    ) {
      if (!recoverPurchases)
        throw new Error('This backup contains an invalid wishlist purchase. Nothing was changed.');
      detached.add(item);
    }
    if (
      !g ||
      annualGoals.has(item.goal_id) ||
      g.track_account ||
      g.current_amount_minor ||
      typeof g.name !== 'string' ||
      !g.name.trim() ||
      typeof g.target_amount_minor !== 'number' ||
      g.target_amount_minor <= 0 ||
      Number(g.reserved_amount_minor) > g.target_amount_minor ||
      ((g.archived || item.purchase_id) && g.reserve_account) ||
      !['high', 'normal', 'later'].includes(String(item.priority)) ||
      typeof item.note !== 'string' ||
      typeof item.product_url !== 'string' ||
      (item.product_url && !validProductUrl(item.product_url)) ||
      !Number.isSafeInteger(item.revision) ||
      (item.purchase_id != null && (typeof item.purchase_id !== 'string' || !item.purchase_id))
    )
      throw new Error('This backup contains an invalid wishlist item. Nothing was changed.');
  }
  const wishes = new Map(snapshot.tables.wishlist_items?.map((w) => [w.goal_id, w]));
  for (const price of snapshot.tables.wish_prices ?? []) {
    const wish = wishes.get(price.goal_id);
    if (
      !wish ||
      !Number.isSafeInteger(price.revision) ||
      Number(price.revision) < 0 ||
      Number(price.revision) > Number(wish.revision) ||
      Number(price.price_minor) <= 0
    )
      throw new Error('This backup contains invalid wishlist price history. Nothing was changed.');
  }
  for (const pref of snapshot.tables.wish_preferences ?? []) {
    const wish = wishes.get(pref.goal_id);
    if (
      !wish ||
      (pref.position != null && (!Number.isSafeInteger(pref.position) || Number(pref.position) < 0)) ||
      (pref.reminder_date && (wish.purchase_id || goalsById.get(pref.goal_id)?.archived))
    )
      throw new Error('This backup contains invalid wishlist preferences. Nothing was changed.');
  }
  for (const link of snapshot.tables.annual_bill_goals ?? []) {
    const rule = rulesById.get(link.rule_id),
      goal = goalsById.get(link.goal_id);
    if (
      !rule ||
      !goal ||
      rule.type !== 'expense' ||
      rule.frequency !== 'yearly' ||
      goal.reserve_account !== 1 ||
      accountsById.get(rule.account_id)?.currency !== accountsById.get(goal.linked_account_id)?.currency
    )
      throw new Error('This backup contains an invalid annual preparation goal. Nothing was changed.');
  }
  return detached;
}

export interface RestoreResult {
  wishlistNotice?: string;
  /**
   * `"table.column"` for each backup key that isn't a real column here and wasn't restored. Non-empty means
   * schema drift or a hand-edited file; surfaced so a partial restore isn't mistaken for a complete one.
   */
  skippedColumns: string[];
  /**
   * Tables this phone had data in that the backup has no section for (an older backup, from before that
   * table existed): restoring empties them, so they're named rather than lost without a word.
   */
  emptiedTables: string[];
}

/**
 * Replaces all local data with a snapshot in one transaction: delete children first, insert parents first.
 * Foreign key checks are deferred until both sides of any circular references have been inserted.
 */
export async function restoreFromSnapshot(snapshot: BackupSnapshot): Promise<RestoreResult> {
  return restoreFromSnapshotOn(await getDb(), snapshot);
}

/** restoreFromSnapshot on a handle the caller already holds (see buildBackupSnapshotOn). */
export async function restoreFromSnapshotOn(
  db: AppDb,
  snapshot: BackupSnapshot,
  {
    recoveryId,
    source = 'import',
    recoverPurchases = false,
    recentlyDeleted = [],
  }: {
    recoveryId?: string;
    source?: 'import' | 'safety-copy';
    recoverPurchases?: boolean;
    /** Only Undo restore has these: the Recently deleted list that stood beside the data being put back. */
    recentlyDeleted?: DeletedRow[];
  } = {}
): Promise<RestoreResult> {
  if (!isValidSnapshotShape(snapshot)) {
    throw new Error('This backup file is damaged or isn’t a Yume backup. Nothing was changed.');
  }
  if (snapshot.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error('This backup was made with a newer version of Yume. Please update the app first.');
  }
  // Version 1 has no reservations; omitted reservation columns use their zero defaults.

  validateRows(snapshot);
  const detached = validateLinks(snapshot, source, recoverPurchases);
  const deleteOrder = [...TABLES].reverse();
  const insertOrder = TABLES;

  // The backup is untrusted JSON: column names come only from the real table schema (via PRAGMA), and unknown
  // row keys are dropped rather than spliced into an INSERT, but recorded and reported (see RestoreResult).
  const columnsByTable: Record<string, Set<string>> = {};
  for (const table of TABLES) {
    const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    columnsByTable[table] = new Set(info.map((c) => c.name));
  }
  const skipped = new Set<string>();
  const emptied: string[] = [];

  // Defer checks inside the transaction so rollback and commit both restore normal enforcement.
  await db.withTransactionAsync(async (tx) => {
    await tx.execAsync('PRAGMA defer_foreign_keys = ON;');
    // This phone's own values for the settings that belong to it (see
    // DEVICE_BOUND_SETTINGS / CURRENT_WINS_SETTINGS), read before the wipe.
    const phoneValues = await tx.getAllAsync<{ key: string; value: string }>(
      `SELECT key, value FROM settings WHERE key IN (${PHONE_SETTINGS.map(() => '?').join(', ')})`,
      PHONE_SETTINGS
    );

    for (const table of TABLES) {
      if (snapshot.tables[table] !== undefined || table === 'settings') continue;
      const had = await tx.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
      if ((had?.n ?? 0) > 0) emptied.push(table);
    }
    for (const table of deleteOrder) {
      await tx.runAsync(`DELETE FROM ${table}`);
    }
    // Recently deleted belongs to the data being replaced, not the backup.
    await tx.runAsync('DELETE FROM deleted_entries');
    for (const entry of recentlyDeleted) {
      await tx.runAsync('INSERT INTO deleted_entries (id, snapshot, deleted_at) VALUES (?, ?, ?)', [
        entry.id,
        entry.snapshot,
        entry.deleted_at,
      ]);
    }
    for (const table of insertOrder) {
      const rows = snapshot.tables[table] ?? [];
      const validColumns = columnsByTable[table];
      for (const sourceRow of rows) {
        const row: BackupRow =
          table === 'settings'
            ? source === 'import'
              ? withoutBackupDismissals(withoutNotificationAcceptance(sourceRow))
              : withoutNotificationAcceptance(sourceRow)
            : table === 'wishlist_items' && detached.has(sourceRow)
              ? { ...sourceRow, purchase_id: null }
              : sourceRow;
        // Without a stamp the repairs run at the next launch, which data from an older backup needs anyway.
        if (
          table === 'settings' &&
          (row.key === ENTRY_DRAFT_KEY || row.key === RESTORE_RECOVERY_KEY || row.key === REPAIRS_KEY)
        )
          continue;
        const columns: string[] = [];
        for (const key of Object.keys(row)) {
          if (validColumns.has(key)) columns.push(key);
          else skipped.add(`${table}.${key}`);
        }
        if (columns.length === 0) continue;
        const placeholders = columns.map(() => '?').join(', ');
        // A category's icon is cosmetic and comes from a file that may be old or hand-edited: a built-in name or one
        // emoji is kept as it is (so a backup carries custom emoji across phones), anything else becomes the tag.
        const values = columns.map((c) =>
          (table === 'categories' || (table === 'savings_goals' && row[c] != null)) && c === 'icon'
            ? normalizeCategoryIcon(row[c])
            : row[c]
        );
        // A damaged file with two value updates for one account and day keeps the later one rather than
        // failing the whole restore on the unique index.
        const verb = table === 'account_valuations' ? 'INSERT OR REPLACE' : 'INSERT';
        await tx.runAsync(
          `${verb} INTO ${table} (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders})`,
          values
        );
      }
    }
    // Device-bound: the backup's copies never survive. Current-wins: the
    // backup's copy survives only when this phone had no value of its own.
    await tx.runAsync(
      `DELETE FROM settings WHERE key IN (${DEVICE_BOUND_SETTINGS.map(() => '?').join(', ')})`,
      DEVICE_BOUND_SETTINGS
    );
    for (const { key, value } of phoneValues) {
      await tx.runAsync(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, value]
      );
    }
    await tx.runAsync(FLAG_SYSTEM_CATEGORIES_SQL);
    // Same reasoning: a backup from before loan_tx_kind existed restores its loan transactions untagged.
    await tx.runAsync(BACKFILL_LOAN_TX_KIND_SQL);
    await repairTrackedRefundLabels(tx);
    // Check the complete snapshot before SQLite commits, so a broken reference gets a useful error.
    const broken = await tx.getAllAsync<{ table: string }>('PRAGMA foreign_key_check');
    if (broken.length > 0) {
      throw new Error(
        `This backup file is incomplete: ${broken.length} record${broken.length === 1 ? '' : 's'} in it point${
          broken.length === 1 ? 's' : ''
        } at data that isn’t in the file. Nothing was changed.`
      );
    }
    if (recoveryId) {
      await tx.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', [
        RESTORE_RECOVERY_KEY,
        recoveryId,
      ]);
    }
  });
  // The restore writes the settings table directly, bypassing db/settings.ts setters; without this,
  // cached-setting readers (formatMoney, accent) would show pre-restore values until the app is relaunched.
  resetSettingsCache();

  return {
    skippedColumns: [...skipped].sort(),
    emptiedTables: emptied,
    ...(detached.size
      ? {
          wishlistNotice: `Wishlist purchases unlinked: ${detached.size}. The original entries were kept. Review these wishes before recording another payment.`,
        }
      : {}),
  };
}

/** What a backup holds, in the terms the restore preview shows. */
export interface BackupSummary {
  entries: number;
  /** The latest entry's date, YYYY-MM-DD, or null with no entries. */
  lastEntryDate: string | null;
  accounts: number;
  loans: number;
}

/** Far beyond any real ledger's backup; a bigger picked file is something else, and reading it as text could exhaust memory. */
export const MAX_BACKUP_FILE_BYTES = 150 * 1024 * 1024;

export function isTooLargeForBackup(bytes: number | null | undefined): boolean {
  return bytes != null && bytes > MAX_BACKUP_FILE_BYTES;
}

/** A backup file's summary — or null when the file isn't a Yume backup at all. */
export function summarizeSnapshot(snapshot: unknown): BackupSummary | null {
  if (!isValidSnapshotShape(snapshot) || snapshot.formatVersion > BACKUP_FORMAT_VERSION) return null;
  const tables = snapshot.tables;
  if (!tables || !Array.isArray(tables.transactions) || !Array.isArray(tables.accounts)) return null;
  if (
    tables.transactions.some((row) => !row || typeof row !== 'object' || Array.isArray(row)) ||
    tables.accounts.some((row) => !row || typeof row !== 'object' || Array.isArray(row))
  )
    return null;
  const dates = tables.transactions
    .map((t: { date?: unknown }) => t.date)
    .filter((d): d is string => typeof d === 'string');
  return {
    entries: tables.transactions.length,
    lastEntryDate: dates.length > 0 ? dates.reduce((a, b) => (b > a ? b : a)) : null,
    accounts: tables.accounts.length,
    loans: Array.isArray(tables.loans) ? tables.loans.length : 0,
  };
}

/** The same summary for what's on the phone right now. */
export async function getCurrentSummary(): Promise<BackupSummary> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    entries: number;
    last: string | null;
    accounts: number;
    loans: number;
  }>(
    `SELECT (SELECT COUNT(*) FROM transactions) AS entries,
       (SELECT MAX(date) FROM transactions) AS last,
       (SELECT COUNT(*) FROM accounts) AS accounts,
       (SELECT COUNT(*) FROM loans) AS loans`
  );
  return {
    entries: row?.entries ?? 0,
    lastEntryDate: row?.last ?? null,
    accounts: row?.accounts ?? 0,
    loans: row?.loans ?? 0,
  };
}

/** IDs work across phones, missing timestamps and same-second saves. */
export async function countMissingEntries(snapshot: BackupSnapshot) {
  const ids = new Set(snapshot.tables.transactions.map((row) => row.id));
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM transactions');
  return rows.reduce((n, row) => (ids.has(row.id) ? n : n + 1), 0);
}
