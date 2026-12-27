import { getDb } from './client';
import { sensitiveOf } from './spendSql';
import { RecurringRule } from '@/types';
import { toLocalIsoDate, addDaysToIsoDate, addMonthsToIsoDate } from '@/lib/date';

/**
 * Subscriptions and bills on the Recurring screen: what running expense rules add up to, and entries that look
 * like they need a rule but lack one. Only ever suggests; "Make recurring" opens the ordinary rule form.
 */

/** How many times a rule runs in an average month (a month ≈ 30.44 days). */
const RUNS_PER_MONTH: Record<RecurringRule['frequency'], number> = {
  daily: 30.44,
  weekly: 30.44 / 7,
  monthly: 1,
  yearly: 1 / 12,
};

/** What one rule comes to in an average month, unrounded. */
export function monthlyCostMinor(rule: RecurringRule): number {
  return (rule.amountMinor * RUNS_PER_MONTH[rule.frequency]) / Math.max(1, rule.intervalCount);
}

export interface SubscriptionSuggestion {
  /** Stable per category and currency; old category-only hidden keys still hide all denominations. */
  key: string;
  categoryId: string;
  categoryName: string;
  /** The parent category's name, when the charge sits in a subcategory. */
  parentName?: string | null;
  icon: string;
  color: string;
  accountId: string;
  currency: string;
  amountMinor: number;
  /** The latest matching entry's date — the rule's next run keeps its day of the month. */
  date: string;
  note: string;
  /** In Subscriptions but no rule; or the same charge seen once a month for a while. */
  source: 'subscriptions' | 'pattern';
  /** For a pattern: how many months in a row it's been seen. */
  months?: number;
  /** Its category is flagged "hide savings & investment amounts" (an SIP, a savings deposit). */
  isSensitive: boolean;
}

interface EntryRow {
  category_id: string;
  category_name: string;
  parent_name: string | null;
  icon: string;
  color: string;
  account_id: string;
  currency: string;
  amount_minor: number;
  date: string;
  note: string;
  is_sensitive: number;
}

/** Category/currency pairs that already have a running expense rule — never suggested again. */
async function categoriesWithRules(): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ category_id: string; currency: string }>(
    `SELECT DISTINCT r.category_id, a.currency FROM recurring_rules r JOIN accounts a ON a.id = r.account_id
     WHERE r.active = 1 AND r.type = 'expense' AND r.category_id IS NOT NULL`
  );
  return new Set(rows.map((r) => suggestionKey(r.category_id, r.currency)));
}

const suggestionKey = (categoryId: string, currency: string) => `sub-${categoryId}:${currency}`;

/**
 * The plus keeps SQLite off the index on loans: nearly every entry has none, so it would read the whole ledger through
 * it instead of the months wanted.
 */
const NO_LOAN = '+t.loan_id IS NULL';

const suggestionFrom = (e: EntryRow, source: SubscriptionSuggestion['source'], months?: number) => ({
  key: suggestionKey(e.category_id, e.currency),
  categoryId: e.category_id,
  categoryName: e.category_name,
  parentName: e.parent_name,
  icon: e.icon,
  color: e.color,
  accountId: e.account_id,
  currency: e.currency,
  amountMinor: e.amount_minor,
  date: e.date,
  note: e.note,
  source,
  ...(months ? { months } : {}),
  isSensitive: !!e.is_sensitive,
});

/**
 * Entries in the last `days` days under a Subscriptions subcategory (or Subscriptions if it has none) with no
 * running rule; the newest entry of each stands in for it.
 */
export async function findUnscheduledSubscriptions(
  days = 60,
  today: string = toLocalIsoDate(new Date())
): Promise<SubscriptionSuggestion[]> {
  const db = await getDb();
  const since = addDaysToIsoDate(today, -days + 1);
  const rows = await db.getAllAsync<EntryRow>(
    `SELECT t.category_id, c.name AS category_name, p.name AS parent_name, c.icon, c.color, t.account_id, a.currency, t.amount_minor, t.date, t.note,
       ${sensitiveOf('c')} AS is_sensitive
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories p ON p.id = c.parent_id
     WHERE t.type = 'expense' AND t.loan_payment_id IS NULL AND ${NO_LOAN}
       AND t.date >= ? AND t.date <= ?
       AND c.archived = 0 AND c.kind = 'expense'
       AND (LOWER(p.name) = 'subscriptions' AND p.parent_id IS NULL
            -- The parent itself only when it has no subcategories: with them,
            -- an entry on the parent is a one-off, not a service.
            OR LOWER(c.name) = 'subscriptions' AND c.parent_id IS NULL
               AND NOT EXISTS (SELECT 1 FROM categories k WHERE k.parent_id = c.id AND k.archived = 0))
     ORDER BY t.date DESC, t.created_at DESC`,
    [since, today]
  );
  const ruled = await categoriesWithRules();
  const seen = new Set<string>();
  const out: SubscriptionSuggestion[] = [];
  for (const r of rows) {
    const key = suggestionKey(r.category_id, r.currency);
    if (ruled.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(suggestionFrom(r, 'subscriptions'));
  }
  return out;
}

/** How close a month's charge must be to the latest one to count as the same charge. */
const PATTERN_AMOUNT_TOLERANCE = 0.1;
const PATTERN_DAY_TOLERANCE = 5;
const PATTERN_MIN_MONTHS = 3;

/**
 * Same charge monthly for 3+ months: same category and currency, within 10% of the latest amount, near its day-of-month,
 * latest this/last month. Skips loan instalments and ruled categories; needs history (empty on new installs).
 */
export async function findMonthlyPatterns(
  today: string = toLocalIsoDate(new Date())
): Promise<SubscriptionSuggestion[]> {
  const db = await getDb();
  const since = addMonthsToIsoDate(today.slice(0, 7) + '-01', -6);
  // SQLite does the matching and hands over one row per category: every expense of seven months used to be read into
  // the app to find a handful of charges. In `latest`, SQLite takes the other columns from the row that holds the MAX.
  const rows = await db.getAllAsync<EntryRow & { months: string }>(
    `WITH entries AS MATERIALIZED (
       SELECT t.category_id, a.currency, t.account_id, t.amount_minor, t.date, t.note,
         t.date || t.created_at AS saved, CAST(substr(t.date, 9, 2) AS INTEGER) AS day
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       WHERE t.type = 'expense' AND t.loan_payment_id IS NULL AND ${NO_LOAN}
         AND t.date >= ? AND t.date <= ?
     ),
     latest AS (SELECT *, MAX(saved) FROM entries GROUP BY category_id, currency)
     SELECT l.category_id, c.name AS category_name, p.name AS parent_name, c.icon, c.color, l.account_id, l.currency,
       l.amount_minor, l.date, l.note, ${sensitiveOf('c')} AS is_sensitive,
       (SELECT GROUP_CONCAT(DISTINCT substr(e.date, 1, 7)) FROM entries e
         WHERE e.category_id = l.category_id AND e.currency = l.currency
           AND ABS(e.amount_minor - l.amount_minor) <= l.amount_minor * ${PATTERN_AMOUNT_TOLERANCE}
           AND ABS(e.day - l.day) <= ${PATTERN_DAY_TOLERANCE}) AS months
     FROM latest l
     JOIN categories c ON c.id = l.category_id
     LEFT JOIN categories p ON p.id = c.parent_id
     WHERE c.archived = 0 AND c.is_system = 0
     ORDER BY l.saved DESC`,
    [since, today]
  );
  const ruled = await categoriesWithRules();

  const thisMonth = today.slice(0, 7);
  const lastMonth = addMonthsToIsoDate(thisMonth + '-01', -1).slice(0, 7);
  const out: SubscriptionSuggestion[] = [];
  for (const latest of rows) {
    if (ruled.has(suggestionKey(latest.category_id, latest.currency))) continue;
    if (latest.date.slice(0, 7) !== thisMonth && latest.date.slice(0, 7) !== lastMonth) continue;
    const matched = new Set(latest.months.split(','));
    // Walk back month by month from the latest one while each has a match.
    let months = 0;
    let month = latest.date.slice(0, 7);
    while (matched.has(month)) {
      months += 1;
      month = addMonthsToIsoDate(month + '-01', -1).slice(0, 7);
    }
    if (months >= PATTERN_MIN_MONTHS) out.push(suggestionFrom(latest, 'pattern', months));
  }
  return out.sort((a, b) => b.amountMinor - a.amountMinor);
}

/**
 * Everything the Recurring screen suggests, minus the ones hidden with ✕:
 * Subscriptions entries first, then patterns not already listed.
 */
export async function getSubscriptionSuggestions(
  hidden: string[],
  today: string = toLocalIsoDate(new Date())
): Promise<SubscriptionSuggestion[]> {
  const [unscheduled, patterns] = await Promise.all([
    findUnscheduledSubscriptions(60, today),
    findMonthlyPatterns(today),
  ]);
  const hide = new Set(hidden);
  const listed = new Set(unscheduled.map((s) => s.key));
  return [...unscheduled, ...patterns.filter((p) => !listed.has(p.key))].filter(
    (s) => !hide.has(s.key) && !hide.has(`sub-${s.categoryId}`)
  );
}
