import { getDb, type AppDb } from './client';
import { newId } from '@/lib/id';
import { addDaysToIsoDate, addMonthsToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { ledgerFlowSql } from './valuationSql';

export interface GoalActivity {
  sequence: number;
  id: string;
  amount_minor: number;
  balance_after_minor: number;
  kind: 'manual' | 'reservation' | 'opening';
  currency: string;
  created_at: string;
}

/** Must share the transaction that changed progress. A journal entry never moves account money. */
export async function recordGoalActivity(
  db: AppDb,
  goalId: string,
  amountMinor: number,
  balanceMinor: number,
  kind: GoalActivity['kind']
): Promise<void> {
  if (!amountMinor) return;
  const row = await db.getFirstAsync<{ currency: string }>(
    `SELECT COALESCE(a.currency, (SELECT value FROM settings WHERE key = 'default_currency'), 'INR') AS currency
     FROM savings_goals g LEFT JOIN accounts a ON a.id = g.linked_account_id WHERE g.id = ?`,
    [goalId]
  );
  if (!row) throw new Error('This goal no longer exists.');
  await db.runAsync(
    'INSERT INTO goal_activity (id, goal_id, amount_minor, balance_after_minor, kind, currency) VALUES (?, ?, ?, ?, ?, ?)',
    [newId(), goalId, amountMinor, balanceMinor, kind, row.currency]
  );
}

/** Stable pagination even when several changes happen within the same second. */
export async function listGoalActivity(goalId: string, before?: number): Promise<GoalActivity[]> {
  const db = await getDb();
  return db.getAllAsync<GoalActivity>(
    `SELECT rowid AS sequence, * FROM goal_activity WHERE goal_id = ? ${before == null ? '' : 'AND rowid < ?'} ORDER BY rowid DESC LIMIT 20`,
    before == null ? [goalId] : [goalId, before]
  );
}

/** What went into a goal lately, less what came out. */
export interface GoalFlow {
  id: string;
  /** Since the first of this month. */
  monthMinor: number;
  /** Over the last GOAL_FLOW_MONTHS. */
  recentMinor: number;
}

/** Counted back from today, so the figure does not drop when a new month starts. */
export const GOAL_FLOW_MONTHS = 3;

/** A local midnight as SQLite writes its UTC timestamps. */
const utcStamp = (localIso: string) =>
  parseLocalIsoDate(localIso).toISOString().slice(0, 19).replace('T', ' ');
/** Only the entries of the way the goal is saved now: money added by hand, or money reserved. */
const OWN_ENTRIES = `h.kind = CASE WHEN g.reserve_account = 1 THEN 'reservation' ELSE 'manual' END`;

/**
 * What reached the free balance of account `a` from a day on: its entries, less what was reserved in it meanwhile. A
 * value update is growth, not saving, so it is left out. `sinceCreated` starts no earlier than the goal itself, so a
 * new goal is not credited with what the account did before.
 */
function followedSince(localIso: string, sinceCreated = false): string {
  const before = `'${addDaysToIsoDate(localIso, -1)}'`;
  const from = `'${utcStamp(localIso)}'`;
  const until = sinceCreated ? `MAX(${before}, date(datetime(g.created_at), 'localtime', '-1 day'))` : before;
  const at = sinceCreated ? `MAX(${from}, datetime(g.created_at))` : from;
  return `(${ledgerFlowSql('a')} - ${ledgerFlowSql('a', until)}
    - COALESCE((SELECT SUM(r.amount_minor) FROM goal_activity r JOIN savings_goals o ON o.id = r.goal_id
        WHERE r.kind = 'reservation' AND o.linked_account_id = a.id
          AND datetime(r.created_at) >= ${at}), 0))`;
}

/** What went into goal `g` from a day on, whichever way it is saved. */
const addedSince = (localIso: string, sinceCreated = false) =>
  `CASE WHEN g.track_account = 1 AND a.id IS NOT NULL THEN ${followedSince(localIso, sinceCreated)}
    ELSE COALESCE((SELECT SUM(h.amount_minor) FROM goal_activity h
      WHERE h.goal_id = g.id AND ${OWN_ENTRIES} AND datetime(h.created_at) >= '${utcStamp(localIso)}'), 0) END`;

/** Every goal's recent flow in one read. A goal with nothing in or out is listed at zero. */
export async function listGoalFlows(today: string): Promise<GoalFlow[]> {
  const month = `${today.slice(0, 7)}-01`;
  // The day after, so a deposit made on the same day every month is counted exactly three times.
  const since = addDaysToIsoDate(addMonthsToIsoDate(today, -GOAL_FLOW_MONTHS), 1);
  return (await getDb()).getAllAsync<GoalFlow>(
    `SELECT g.id, ${addedSince(month)} AS monthMinor, ${addedSince(since, true)} AS recentMinor
     FROM savings_goals g LEFT JOIN accounts a ON a.id = g.linked_account_id
     WHERE g.archived = 0 AND NOT EXISTS (SELECT 1 FROM wishlist_items w WHERE w.goal_id = g.id)`
  );
}

/** The last `count` calendar months of one goal, oldest first, this month last. */
export async function listGoalMonths(
  goalId: string,
  today: string,
  count = 4
): Promise<{ month: string; minor: number }[]> {
  const starts = Array.from({ length: count }, (_, i) =>
    addMonthsToIsoDate(`${today.slice(0, 7)}-01`, i + 1 - count)
  );
  const row = await (
    await getDb()
  ).getFirstAsync<Record<string, number>>(
    `SELECT ${starts.map((s, i) => `${addedSince(s)} AS m${i}`).join(', ')}
     FROM savings_goals g LEFT JOIN accounts a ON a.id = g.linked_account_id WHERE g.id = ?`,
    [goalId]
  );
  return starts.map((month, i) => ({
    month,
    minor: (row?.[`m${i}`] ?? 0) - (i + 1 < count ? (row?.[`m${i + 1}`] ?? 0) : 0),
  }));
}
