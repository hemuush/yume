import { getDb } from './client';
import type { AppDb } from './dbTypes';
import type { RecurringRuleRow, TransactionRow } from './rows';
import { followAnnualBillOn, nextBillPayment } from './annualBills';
import { advanceDate } from '@/lib/recurrence';
import { dayOfIsoDate } from '@/lib/date';
import type { RecurrenceFrequency } from '@/types';

/**
 * Deleting the entry a schedule recorded leaves the schedule a run ahead, so recording it again would use up the next
 * one. "Keep it due" moves the schedule back instead, and marks that run so it waits to be recorded or skipped rather
 * than being posted again by itself. The mark lasts only while the run is the schedule's next one.
 */

export interface KeepDueOffer {
  ruleId: string;
  /** The schedule's note, or its category's name. */
  name: string;
  /** The run the entry was, which would be due again. */
  dueDate: string;
  /** The run the schedule waits for now; null when it has ended. */
  nextDate: string | null;
  frequency: RecurrenceFrequency;
  intervalCount: number;
}

type RuleRow = RecurringRuleRow & { category_name: string | null };
type Entry = Pick<TransactionRow, 'id' | 'date' | 'rule_id' | 'split_id'>;

async function offerOn(db: AppDb, entry: Entry): Promise<{ offer: KeepDueOffer; row: RuleRow } | null> {
  if (!entry.rule_id || entry.split_id) return null;
  const row = await db.getFirstAsync<RuleRow>(
    `SELECT r.*, c.name AS category_name FROM recurring_rules r LEFT JOIN categories c ON c.id = r.category_id
     WHERE r.id = ?`,
    [entry.rule_id]
  );
  if (!row) return null;
  // A date or amount set for the next run alone has nowhere to wait if the schedule steps back.
  if (row.scheduled_date || row.next_amount_minor != null) return null;
  const ended = !!row.end_date && row.next_run_date > row.end_date;
  // Paused by the person: it stays as they left it.
  if (!row.active && !ended) return null;
  const count = Math.max(1, row.interval_count);
  const anchor = row.anchor_day ?? dayOfIsoDate(row.next_run_date);
  const dueDate = advanceDate(row.next_run_date, row.frequency, -count, anchor);
  // Older than the run just before the next one: a later run was recorded or skipped since.
  if (entry.date <= advanceDate(dueDate, row.frequency, -count, anchor)) return null;
  const later = await db.getFirstAsync(
    'SELECT 1 FROM transactions WHERE rule_id = ? AND id <> ? AND date >= ?',
    [row.id, entry.id, entry.date]
  );
  if (later) return null;
  return {
    row,
    offer: {
      ruleId: row.id,
      name: row.note.trim() || row.category_name || 'scheduled entry',
      dueDate,
      nextDate: ended ? null : row.next_run_date,
      frequency: row.frequency,
      intervalCount: count,
    },
  };
}

/** What deleting this entry can offer; null when there is no run to bring back. */
export async function getKeepDueOffer(entryId: string): Promise<KeepDueOffer | null> {
  const db = await getDb();
  const entry = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [entryId]);
  if (!entry) return null;
  return (await offerOn(db, entry))?.offer ?? null;
}

/** Makes the deleted entry's run due again, inside the transaction that deletes it. */
export async function holdRunOn(tx: AppDb, entry: Entry): Promise<void> {
  const found = await offerOn(tx, entry);
  if (!found) throw new Error('That scheduled entry has changed since. Delete again to check it.');
  const { row, offer } = found;
  await tx.runAsync(
    'UPDATE recurring_rules SET next_run_date = ?, active = 1, held_date = ?, held_entry_id = ? WHERE id = ?',
    [offer.dueDate, offer.dueDate, entry.id, row.id]
  );
  await followAnnualBillOn(tx, row.id, nextBillPayment(row), {
    amountMinor: row.amount_minor,
    date: offer.dueDate,
  });
}

/**
 * The deleted entry is back: its run is recorded again, so the schedule moves on as before. Nothing happens if the run
 * was recorded, skipped or moved in the meantime. Says whether the schedule moved.
 */
export async function releaseRunOn(tx: AppDb, entryId: string): Promise<boolean> {
  const row = await tx.getFirstAsync<RecurringRuleRow>(
    'SELECT * FROM recurring_rules WHERE held_entry_id = ? AND held_date = next_run_date',
    [entryId]
  );
  if (!row) return false;
  const base = row.scheduled_date ?? row.next_run_date;
  const next = advanceDate(
    base,
    row.frequency,
    Math.max(1, row.interval_count),
    row.anchor_day ?? dayOfIsoDate(base)
  );
  const ended = !!row.end_date && next > row.end_date;
  await tx.runAsync(
    `UPDATE recurring_rules SET next_run_date = ?, active = ?, held_date = NULL, held_entry_id = NULL,
       next_amount_minor = NULL, scheduled_date = NULL WHERE id = ?`,
    [next, ended ? 0 : row.active, row.id]
  );
  if (!ended)
    await followAnnualBillOn(tx, row.id, nextBillPayment(row), { amountMinor: row.amount_minor, date: next });
  return true;
}
