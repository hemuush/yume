import { getDb } from './client';
import type { AppDb } from './dbTypes';
import type { RecurringRuleRow } from './rows';
import type { TransactionType } from '@/types';
import { addDaysToIsoDate, dayOfIsoDate, wholeDaysBetween } from '@/lib/date';
import { advanceDate } from '@/lib/recurrence';
import { rebuildAttentionNotificationsAfterCommit } from './afterCommit';
import {
  followAnnualBillOn,
  nextBillPayment,
  readBillGoalOn,
  restoreBillGoalOn,
  spendAnnualBillMoneyOn,
  type BillGoalState,
} from './annualBills';

/** What settling did to a yearly bill's goal, for the one-tap undo that may follow. */
const settledGoals = new Map<string, { before: BillGoalState | null; after: BillGoalState | null }>();

/** Matching an entry typed in by hand to a scheduled one that is about to be recorded, and moving that one on. */

export interface DueRule {
  ruleId: string;
  /** The schedule's note, or its category's name. */
  name: string;
  /** The occurrence this would be. */
  dueDate: string;
  /** The one after it; null when the schedule ends with this one. */
  nextDate: string | null;
  /** What was set for this occurrence alone, so an undo puts it back. */
  oneOff: { amountMinor: number | null; scheduledDate: string | null };
}

/** How far from its due date an entry can be and still be that payment. */
const NEAR_DAYS = 7;
/** A yearly bill (insurance, a subscription) is often paid weeks ahead, and nothing else that amount is likely. */
const NEAR_DAYS_YEARLY = 30;
const CADENCE_DAYS = { daily: 1, weekly: 7, monthly: 30, yearly: 365 } as const;

const followingRun = (row: RecurringRuleRow): string => {
  const base = row.scheduled_date ?? row.next_run_date;
  return advanceDate(
    base,
    row.frequency,
    Math.max(1, row.interval_count),
    row.anchor_day ?? dayOfIsoDate(base)
  );
};

/**
 * The running schedule this entry looks like: same type, currency and amount (or the schedule's own note, when the price
 * has changed), the same account or category (both accounts, for a transfer), due within a week, or a month for a yearly
 * one. A schedule that repeats often only matches nearer its date, so one coffee is not the next one. `except` leaves out
 * schedules already spoken for. Null when there is none. It only finds; the person says whether it is the same payment.
 */
export async function findDueRule(
  entry: {
    type: TransactionType;
    accountId: string;
    toAccountId?: string | null;
    categoryId?: string | null;
    amountMinor: number;
    date: string;
    note?: string;
  },
  except: ReadonlySet<string> = new Set()
): Promise<DueRule | null> {
  const db = await getDb();
  const note = (entry.note ?? '').trim();
  const rows = await db.getAllAsync<RecurringRuleRow & { category_name: string | null }>(
    `SELECT r.*, c.name AS category_name FROM recurring_rules r LEFT JOIN categories c ON c.id = r.category_id
     JOIN accounts own ON own.id = r.account_id JOIN accounts paid ON paid.id = ?
     WHERE r.active = 1 AND r.type = ? AND own.currency = paid.currency
       AND (COALESCE(r.next_amount_minor, r.amount_minor) = ? OR (? != '' AND lower(trim(r.note)) = lower(?)))
       AND r.next_run_date BETWEEN ? AND ? AND (r.end_date IS NULL OR r.next_run_date <= r.end_date)
       AND (${
         entry.type === 'transfer'
           ? 'r.account_id = ? AND r.to_account_id = ?'
           : 'r.account_id = ? OR r.category_id = ?'
       })`,
    [
      entry.accountId,
      entry.type,
      entry.amountMinor,
      note,
      note,
      addDaysToIsoDate(entry.date, -NEAR_DAYS_YEARLY),
      addDaysToIsoDate(entry.date, NEAR_DAYS_YEARLY),
      entry.accountId,
      (entry.type === 'transfer' ? entry.toAccountId : entry.categoryId) ?? '',
    ]
  );
  const away = (r: RecurringRuleRow) => Math.abs(wholeDaysBetween(entry.date, r.next_run_date));
  // The same amount first, then the same account and category, then the nearest date.
  const amount = (r: RecurringRuleRow) =>
    Number((r.next_amount_minor ?? r.amount_minor) === entry.amountMinor);
  const both = (r: RecurringRuleRow) =>
    Number(r.account_id === entry.accountId && (r.category_id ?? null) === (entry.categoryId ?? null));
  const [best] = rows
    .filter(
      (r) =>
        !except.has(r.id) &&
        away(r) <= (r.frequency === 'yearly' ? NEAR_DAYS_YEARLY : NEAR_DAYS) &&
        away(r) * 2 < CADENCE_DAYS[r.frequency] * Math.max(1, r.interval_count)
    )
    .sort((a, b) => amount(b) - amount(a) || both(b) - both(a) || away(a) - away(b));
  if (!best) return null;
  const nextDate = followingRun(best);
  return {
    ruleId: best.id,
    name: best.note.trim() || best.category_name || 'scheduled entry',
    dueDate: best.next_run_date,
    nextDate: best.end_date && nextDate > best.end_date ? null : nextDate,
    oneOff: { amountMinor: best.next_amount_minor ?? null, scheduledDate: best.scheduled_date ?? null },
  };
}

/** Moves a schedule past the occurrence an entry was, inside the transaction that saves the entry. */
export async function settleOccurrenceOn(
  tx: AppDb,
  settles: Pick<DueRule, 'ruleId' | 'dueDate'>,
  paidMinor: number
): Promise<void> {
  const row = await tx.getFirstAsync<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [
    settles.ruleId,
  ]);
  if (!row?.active || row.next_run_date !== settles.dueDate)
    throw new Error('That scheduled entry has changed since. Save again to check it.');
  const next = followingRun(row);
  await tx.runAsync(
    'UPDATE recurring_rules SET next_run_date = ?, active = ?, next_amount_minor = NULL, scheduled_date = NULL WHERE id = ?',
    [next, row.end_date && next > row.end_date ? 0 : 1, row.id]
  );
  const before = await readBillGoalOn(tx, row.id);
  await spendAnnualBillMoneyOn(tx, row.id, paidMinor);
  if (!(row.end_date && next > row.end_date))
    await followAnnualBillOn(tx, row.id, nextBillPayment(row), {
      amountMinor: row.amount_minor,
      date: next,
    });
  settledGoals.set(`${row.id}:${settles.dueDate}`, { before, after: await readBillGoalOn(tx, row.id) });
}

/** Takes back an entry logged with one tap a moment ago: the schedule it settled is due again, if it hasn't moved since. */
export async function unsettleOccurrence(due: DueRule): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const row = await tx.getFirstAsync<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [
      due.ruleId,
    ]);
    if (!row || row.next_run_date <= due.dueDate) return;
    if (due.nextDate ? row.next_run_date !== due.nextDate : row.active) return;
    await tx.runAsync(
      'UPDATE recurring_rules SET next_run_date = ?, active = 1, next_amount_minor = ?, scheduled_date = ? WHERE id = ?',
      [due.dueDate, due.oneOff.amountMinor, due.oneOff.scheduledDate, row.id]
    );
    const goal = settledGoals.get(`${row.id}:${due.dueDate}`);
    if (goal) await restoreBillGoalOn(tx, goal.before, goal.after);
  });
  await rebuildAttentionNotificationsAfterCommit('recurringAlerts');
}
