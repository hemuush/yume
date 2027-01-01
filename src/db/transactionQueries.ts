import { getDb, type SqlParam } from './client';
import type { TransactionRow } from './rows';
import { rowToTransaction } from './transactionRow';
import { INCOME_ROWS, PUBLIC_CATEGORY_FAMILY, SPEND_AMOUNT, SPEND_ROWS } from './spendSql';
import { getDefaultCurrency, type PinnedRepeat } from './settings';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { parseSearchQuery, writtenDate } from '@/lib/searchQuery';
import type { Transaction, TransactionType } from '@/types';

export async function listTransactions(filters?: {
  currency?: string;
  accountId?: string;
  categoryId?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
  /**
   * With `categoryId`, also match its subcategories: the same rollup Reports' "Where it went" totals use, so a
   * category's list is exactly what its total was built from. No-op without subcategories.
   */
  includeSubcategories?: boolean;
  /** Filter before LIMIT, so ordinary income cannot crowd spending/refunds out of budget details. */
  spendingOnly?: boolean;
}): Promise<Transaction[]> {
  const db = await getDb();
  const clauses: string[] = [];
  const args: SqlParam[] = [];
  if (filters?.spendingOnly) clauses.push(SPEND_ROWS);

  if (filters?.currency) {
    clauses.push('account_id IN (SELECT id FROM accounts WHERE currency = ?)');
    args.push(filters.currency);
  }

  if (filters?.accountId) {
    clauses.push('(account_id = ? OR to_account_id = ?)');
    args.push(filters.accountId, filters.accountId);
  }
  if (filters?.categoryId && filters.includeSubcategories) {
    clauses.push('(category_id = ? OR category_id IN (SELECT id FROM categories WHERE parent_id = ?))');
    args.push(filters.categoryId, filters.categoryId);
  } else if (filters?.categoryId) {
    clauses.push('category_id = ?');
    args.push(filters.categoryId);
  }
  if (filters?.fromDate) {
    clauses.push('date >= ?');
    args.push(filters.fromDate);
  }
  if (filters?.toDate) {
    clauses.push('date <= ?');
    args.push(filters.toDate);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  // A NaN limit (e.g. from parseInt('')) interpolated into the query gave "LIMIT NaN", a SQLite syntax error:
  // parameterized like other values, and omitted unless a valid positive integer.
  const hasLimit = Number.isFinite(filters?.limit) && (filters?.limit as number) > 0;
  if (hasLimit) args.push(Math.floor(filters!.limit as number));
  const rows = await db.getAllAsync<TransactionRow>(
    // A split part carries its whole payment's total, for "Part of a ₹1,850 split".
    `SELECT t.*,
       (SELECT SUM(s.amount_minor) FROM transactions s WHERE s.split_id = t.split_id) AS split_total_minor
     FROM transactions t ${where} ORDER BY date DESC, (day_rank IS NOT NULL) ASC, day_rank ASC, created_at DESC ${hasLimit ? 'LIMIT ?' : ''}`,
    args
  );
  return rows.map(rowToTransaction);
}

/**
 * Most-used amounts for a category in the last 90 days (Add's quick-pick). Ranked by how often an exact amount
 * recurs, not recency, so repeats beat a recent one-off; ties go to the latest. 90 days sheds old habits.
 * Refunds are left out: money that came back isn't an amount you spend.
 */
export async function getFrequentAmountsForCategory(
  categoryId: string,
  limit = 4,
  today: string = toLocalIsoDate(new Date()),
  hideSensitive = false,
  accountCurrency?: string
): Promise<number[]> {
  const db = await getDb();
  const currency = accountCurrency ?? (await getDefaultCurrency());
  const since = addDaysToIsoDate(today, -90);
  // Same currency scoping as every other aggregate (see getPeriodSummary): without the accounts join, a
  // foreign-currency transaction would rank among default-currency ones with its face value mislabeled.
  const rows = await db.getAllAsync<{ amount_minor: number }>(
    `SELECT t.amount_minor as amount_minor, COUNT(*) as freq, MAX(t.date) as lastDate
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     JOIN categories c ON c.id = t.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     WHERE t.category_id = ? AND a.currency = ? AND t.date >= ? AND t.date <= ? AND t.is_refund = 0
       AND (? = 0 OR (c.is_sensitive = 0 AND COALESCE(pc.is_sensitive, 0) = 0))
     GROUP BY t.amount_minor
     ORDER BY freq DESC, lastDate DESC, t.amount_minor ASC
     LIMIT ?`,
    [categoryId, currency, since, today, hideSensitive ? 1 : 0, limit]
  );
  return rows.map((r) => r.amount_minor);
}

/**
 * The account most recently used with a category, if any: Add picks it as the default once a category is
 * chosen. Archived accounts are skipped.
 */
export async function getLastAccountForCategory(categoryId: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ account_id: string }>(
    `SELECT t.account_id AS account_id
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.category_id = ? AND a.archived = 0
     ORDER BY t.date DESC, t.created_at DESC
     LIMIT 1`,
    [categoryId]
  );
  return row?.account_id ?? null;
}

/** How long after saving an entry an identical one counts as a possible repeat. */
const REPEAT_WINDOW_MINUTES = 30;

/** `created_at`'s own format: UTC, "YYYY-MM-DD HH:MM:SS" (SQLite's datetime('now')). */
function toSqliteUtc(d: Date): string {
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

/** The latest date any entry has; it can be ahead of today. Null with no entries. */
export async function getLastEntryDate(): Promise<string | null> {
  const row = await (
    await getDb()
  ).getFirstAsync<{ last: string | null }>('SELECT MAX(date) AS last FROM transactions');
  return row?.last ?? null;
}

/**
 * An identical entry (type, account(s), category, amount, date) saved within REPEAT_WINDOW_MINUTES, or null;
 * returns its ISO save time. Add asks "add it anyway?": a double tap or forgotten entry is the usual cause.
 */
export async function findRecentRepeat(
  input: {
    type: TransactionType;
    accountId: string;
    toAccountId: string | null;
    categoryId: string | null;
    amountMinor: number;
    date: string;
  },
  now: Date = new Date()
): Promise<{ savedAt: string } | null> {
  const db = await getDb();
  const since = toSqliteUtc(new Date(now.getTime() - REPEAT_WINDOW_MINUTES * 60_000));
  const row = await db.getFirstAsync<{ created_at: string }>(
    `SELECT created_at FROM transactions
     WHERE type = ? AND account_id = ? AND IFNULL(to_account_id, '') = ? AND IFNULL(category_id, '') = ?
       AND amount_minor = ? AND date = ? AND created_at >= ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [
      input.type,
      input.accountId,
      input.toAccountId ?? '',
      input.categoryId ?? '',
      input.amountMinor,
      input.date,
      since,
    ]
  );
  return row ? { savedAt: `${row.created_at.replace(' ', 'T')}Z` } : null;
}

const SEARCH_FROM = `FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN accounts ta ON ta.id = t.to_account_id`;

/** What a search matches, for the list and its totals alike. Null when the query says nothing. */
function searchFilter(
  query: string,
  today: string,
  maskPrivateAmounts: boolean
): { where: string; params: (string | number)[] } | null {
  const { date, range, words } = parseSearchQuery(query, today);
  if (!date && !range && words.length === 0) return null;
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  // `%` and `_` are SQL LIKE wildcards: unescaped, searching a literal "50%" would match "50" followed by
  // anything (silent over-matching).
  const contains = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const from = range?.from ?? date;
  if (from) {
    const written = writtenDate(query, today);
    clauses.push(`(t.date BETWEEN ? AND ?${written ? " OR t.note LIKE ? ESCAPE '\\'" : ''})`);
    params.push(from, range?.to ?? from, ...(written ? [contains(written)] : []));
  }
  for (const word of words) {
    const like = contains(word.text);
    // Names are looked up once each, not compared again on every entry of a long ledger.
    const text = `t.note LIKE ? ESCAPE '\\' OR t.category_id IN (
      SELECT named.id FROM categories named LEFT JOIN categories parent ON parent.id = named.parent_id
      WHERE named.name LIKE ? ESCAPE '\\' OR parent.name LIKE ? ESCAPE '\\')
      OR t.account_id IN (SELECT id FROM accounts WHERE name LIKE ? ESCAPE '\\')
      OR t.to_account_id IN (SELECT id FROM accounts WHERE name LIKE ? ESCAPE '\\') OR t.id IN (
      SELECT e.transaction_id FROM person_ledger_entries e JOIN people p ON p.id = e.person_id
      WHERE e.transaction_id IS NOT NULL AND p.name LIKE ? ESCAPE '\\')`;
    if (word.amountMinor) {
      const publicAmount = maskPrivateAmounts
        ? ` AND CASE WHEN t.type = 'transfer'
            THEN COALESCE(a.type, 'savings') != 'savings' AND COALESCE(ta.type, 'savings') != 'savings'
            ELSE t.category_id IS NULL OR (c.id IS NOT NULL AND COALESCE(c.is_sensitive, 0) = 0
              AND (c.parent_id IS NULL OR (pc.id IS NOT NULL AND COALESCE(pc.is_sensitive, 0) = 0)))
          END`
        : '';
      clauses.push(`(${text} OR (t.amount_minor BETWEEN ? AND ?${publicAmount}))`);
      params.push(like, like, like, like, like, like, word.amountMinor.min, word.amountMinor.max);
    } else {
      clauses.push(`(${text})`);
      params.push(like, like, like, like, like, like);
    }
  }
  return { where: clauses.join(' AND '), params };
}

/**
 * Cross-period search: each word must match note, category name, account (either transfer side) or the friend it is with;
 * numbers also match the amount, a day ("24 sep") or a month ("sep 2025") the date (parseSearchQuery). Deliberately not period-scoped.
 */
export async function searchTransactions(
  query: string,
  limit = 50,
  today: string = toLocalIsoDate(new Date()),
  maskPrivateAmounts = false
): Promise<Transaction[]> {
  const filter = searchFilter(query, today, maskPrivateAmounts);
  if (!filter) return [];
  const db = await getDb();
  const cappedLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 50;
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT t.* ${SEARCH_FROM}
     WHERE ${filter.where}
     ORDER BY t.date DESC, t.created_at DESC
     LIMIT ?`,
    [...filter.params, cappedLimit]
  );
  return rows.map(rowToTransaction);
}

/** Everything a search matches, not only what its list holds. Amounts are in the default currency. */
export interface SearchTotals {
  count: number;
  /** Spending less refunds, as every other total counts it. */
  spentMinor: number;
  receivedMinor: number;
  /** Transfers between the person's own accounts. */
  movedMinor: number;
  /** Matches the amounts leave out: another currency, or hidden by "hide savings & investment amounts". */
  leftOut: number;
}

export async function getSearchTotals(
  query: string,
  today: string = toLocalIsoDate(new Date()),
  maskPrivateAmounts = false
): Promise<SearchTotals> {
  const none = { count: 0, spentMinor: 0, receivedMinor: 0, movedMinor: 0, leftOut: 0 };
  const filter = searchFilter(query, today, maskPrivateAmounts);
  if (!filter) return none;
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const shown = maskPrivateAmounts
    ? `(a.currency = ? AND CASE WHEN t.type = 'transfer'
         THEN a.type != 'savings' AND COALESCE(ta.type, 'savings') != 'savings'
         ELSE ${PUBLIC_CATEGORY_FAMILY} END)`
    : '(a.currency = ?)';
  const row = await db.getFirstAsync<{
    count: number;
    spent: number | null;
    received: number | null;
    moved: number | null;
    shown: number | null;
  }>(
    `SELECT COUNT(*) AS count,
       SUM(CASE WHEN shown = 1 THEN spent END) AS spent, SUM(CASE WHEN shown = 1 THEN received END) AS received,
       SUM(CASE WHEN shown = 1 THEN moved END) AS moved, SUM(shown) AS shown
     FROM (SELECT CASE WHEN ${shown} THEN 1 ELSE 0 END AS shown,
         CASE WHEN ${SPEND_ROWS} THEN ${SPEND_AMOUNT} ELSE 0 END AS spent,
         CASE WHEN ${INCOME_ROWS} THEN t.amount_minor ELSE 0 END AS received,
         CASE WHEN t.type = 'transfer' THEN t.amount_minor ELSE 0 END AS moved
       ${SEARCH_FROM}
       WHERE ${filter.where})`,
    [currency, ...filter.params]
  );
  if (!row) return none;
  return {
    count: row.count,
    spentMinor: row.spent ?? 0,
    receivedMinor: row.received ?? 0,
    movedMinor: row.moved ?? 0,
    leftOut: row.count - (row.shown ?? 0),
  };
}

export interface RepeatEntry {
  isSensitive?: boolean;
  type: 'expense' | 'income';
  accountId: string;
  accountCurrency: string;
  categoryId: string;
  categoryName: string;
  /** The parent's name when the category is a subcategory, so same-named children can be told apart. */
  parentName: string | null;
  categoryIcon: string;
  categoryColor: string;
  amountMinor: number;
  /** The note from the most recent occurrence, '' if it had none. */
  note: string;
  timesLogged: number;
}

/**
 * Entries (type, account, category, amount) hand-logged 2+ times in 90 days, most repeated first (Log again).
 * Skips loan/friend and built-in-category entries (mis-filed), recurring-rule ones (double), archived/savings
 * and parts of a split (one payment, not an entry of its own).
 */
export async function getRepeatEntries(
  limit = 3,
  today: string = toLocalIsoDate(new Date()),
  type?: 'expense' | 'income'
): Promise<RepeatEntry[]> {
  const db = await getDb();
  const since = addDaysToIsoDate(today, -90);
  // `t.note` is a bare column next to the single MAX(): SQLite takes it from
  // that same row, i.e. the most recent occurrence's note.
  // The pluses keep SQLite off the indexes on split and loan: nearly every entry has neither, so it would read the whole
  // ledger through them instead of the 90 days wanted, each time Add opens.
  const rows = await db.getAllAsync<{
    type: 'expense' | 'income';
    account_id: string;
    currency: string;
    category_id: string;
    category_name: string;
    parent_name: string | null;
    category_icon: string;
    category_color: string;
    is_sensitive: number;
    amount_minor: number;
    freq: number;
    last_key: string;
    note: string;
  }>(
    `SELECT t.type AS type, t.account_id AS account_id, a.currency AS currency,
       t.category_id AS category_id, c.name AS category_name, pc.name AS parent_name, c.icon AS category_icon, c.color AS category_color,
       t.amount_minor AS amount_minor, MAX(c.is_sensitive, COALESCE(pc.is_sensitive, 0)) AS is_sensitive, COUNT(*) AS freq,
       MAX(t.date || ' ' || t.created_at) AS last_key, t.note AS note
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     LEFT JOIN categories pc ON pc.id = c.parent_id
     JOIN accounts a ON a.id = t.account_id
     WHERE t.type IN ('expense', 'income') AND (? IS NULL OR t.type = ?) AND +t.loan_id IS NULL AND t.is_refund = 0
       AND +t.split_id IS NULL
       AND c.archived = 0 AND c.is_system = 0 AND a.archived = 0 AND a.type != 'savings'
       AND t.date >= ? AND t.date <= ?
       AND NOT EXISTS (SELECT 1 FROM loan_payments lp WHERE lp.transaction_id = t.id)
       AND NOT EXISTS (SELECT 1 FROM person_ledger_entries pe WHERE pe.transaction_id = t.id)
       AND NOT EXISTS (
         SELECT 1 FROM recurring_rules r
         WHERE r.active = 1 AND r.type = t.type AND r.account_id = t.account_id
           AND r.category_id = t.category_id AND r.amount_minor = t.amount_minor
       )
     GROUP BY t.type, t.account_id, t.category_id, t.amount_minor
     HAVING COUNT(*) >= 2
     ORDER BY freq DESC, last_key DESC
     LIMIT ?`,
    [type ?? null, type ?? null, since, today, limit]
  );
  return rows.map((r) => ({
    type: r.type,
    accountId: r.account_id,
    accountCurrency: r.currency,
    categoryId: r.category_id,
    categoryName: r.category_name,
    parentName: r.parent_name,
    categoryIcon: r.category_icon,
    categoryColor: r.category_color,
    isSensitive: !!r.is_sensitive,
    amountMinor: r.amount_minor,
    note: r.note ?? '',
    timesLogged: r.freq,
  }));
}

/**
 * The pinned Log again entries as they would be logged now, in pin order. One whose account or category has
 * since been archived or removed is left out; the pin itself stays, so it comes back if they do.
 */
export async function getPinnedEntries(pins: PinnedRepeat[]): Promise<RepeatEntry[]> {
  const db = await getDb();
  const entries: RepeatEntry[] = [];
  for (const pin of pins) {
    const row = await db.getFirstAsync<{
      currency: string;
      category_name: string;
      parent_name: string | null;
      category_icon: string;
      category_color: string;
      is_sensitive: number;
    }>(
      `SELECT a.currency AS currency, c.name AS category_name, pc.name AS parent_name, c.icon AS category_icon,
         c.color AS category_color, MAX(c.is_sensitive, COALESCE(pc.is_sensitive, 0)) AS is_sensitive
       FROM categories c
       LEFT JOIN categories pc ON pc.id = c.parent_id
       JOIN accounts a ON a.id = ?
       WHERE c.id = ? AND c.kind = ? AND c.archived = 0 AND c.is_system = 0
         AND a.archived = 0 AND a.type != 'savings'`,
      [pin.accountId, pin.categoryId, pin.type]
    );
    if (!row) continue;
    entries.push({
      type: pin.type,
      accountId: pin.accountId,
      accountCurrency: row.currency,
      categoryId: pin.categoryId,
      categoryName: row.category_name,
      parentName: row.parent_name,
      categoryIcon: row.category_icon,
      categoryColor: row.category_color,
      isSensitive: !!row.is_sensitive,
      amountMinor: pin.amountMinor,
      note: pin.note,
      timesLogged: 0,
    });
  }
  return entries;
}

/** How many transactions exist at all — a cheap COUNT for UI that only needs "is there real data yet". */
export async function countTransactions(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions');
  return row?.n ?? 0;
}

export async function getTransactionById(id: string): Promise<Transaction | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
  return row ? rowToTransaction(row) : null;
}
