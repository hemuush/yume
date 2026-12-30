import { getDb } from './client';
import type { RecurringRuleRow } from './rows';
import { rowToRule, updateRecurringRule } from './recurring';
import type { RecurringRule, Transaction } from '@/types';

/** The schedule behind an entry it recorded, and carrying an edit of that entry on to the ones still to come. */

export interface EntryRule {
  rule: RecurringRule;
  /** The schedule's note, or its category's name. */
  name: string;
}

/** The schedule that recorded an entry; null when it has since been deleted. */
export async function getEntryRule(ruleId: string): Promise<EntryRule | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RecurringRuleRow & { category_name: string | null }>(
    `SELECT r.*, c.name AS category_name FROM recurring_rules r LEFT JOIN categories c ON c.id = r.category_id
     WHERE r.id = ?`,
    [ruleId]
  );
  return row
    ? { rule: rowToRule(row), name: row.note.trim() || row.category_name || 'Scheduled transfer' }
    : null;
}

type RuleFields = Pick<RecurringRule, 'amountMinor' | 'accountId' | 'toAccountId'>;
type Entry = Pick<Transaction, 'type' | 'amountMinor' | 'accountId' | 'toAccountId'>;

export interface FutureChange extends EntryRule {
  /** Only what the edit changed and the schedule still has the old way. */
  change: Partial<RuleFields>;
}

/**
 * What an edit of a scheduled entry's amount or account would change in its schedule. Null when there is nothing to
 * ask: the entry is no longer of that kind, the schedule already has it so, was deleted or is over, or has recorded a
 * later entry (correcting an old month says nothing about the next one).
 */
export async function findFutureChange(
  before: Entry & Pick<Transaction, 'id' | 'date' | 'ruleId'>,
  after: Entry
): Promise<FutureChange | null> {
  if (!before.ruleId || before.type !== after.type) return null;
  const found = await getEntryRule(before.ruleId);
  if (!found || found.rule.type !== after.type) return null;
  const { rule } = found;
  if (rule.endDate && rule.nextRunDate > rule.endDate) return null;
  const change: Partial<RuleFields> = {};
  if (after.amountMinor !== before.amountMinor && after.amountMinor !== rule.amountMinor)
    change.amountMinor = after.amountMinor;
  if (after.accountId !== before.accountId && after.accountId !== rule.accountId)
    change.accountId = after.accountId;
  const toAccountId = after.toAccountId ?? null;
  if (toAccountId !== (before.toAccountId ?? null) && toAccountId !== rule.toAccountId)
    change.toAccountId = toAccountId;
  if (Object.keys(change).length === 0) return null;
  const db = await getDb();
  const later = await db.getFirstAsync(
    'SELECT 1 FROM transactions WHERE rule_id = ? AND id <> ? AND date > ?',
    [rule.id, before.id, before.date]
  );
  return later ? null : { ...found, change };
}

/**
 * Changes the schedule, once the person has said so. Its dates and what is set for the next one alone stay. Returns what
 * puts it back, for undoing the edit this came from; anything changed again since is left as it is.
 */
export async function changeFutureOnes({ rule, change }: FutureChange): Promise<() => Promise<void>> {
  const latest = await getEntryRule(rule.id);
  if (!latest) throw new Error('That scheduled entry was deleted.');
  await updateRecurringRule(rule.id, { ...latest.rule, ...change });
  const { amountMinor, accountId, toAccountId } = latest.rule;
  const old: RuleFields = { amountMinor, accountId, toAccountId };
  return async () => {
    const now = await getEntryRule(rule.id);
    if (!now) return;
    const keys = (Object.keys(change) as (keyof RuleFields)[]).filter((k) => now.rule[k] === change[k]);
    if (!keys.length) return;
    await updateRecurringRule(rule.id, {
      ...now.rule,
      ...Object.fromEntries(keys.map((k) => [k, old[k]])),
    });
  };
}

/**
 * A running schedule that already records this very entry (same kind, accounts, category, amount and note), so a second
 * one isn't made for it by mistake. Null when there is none.
 */
export async function findSameSchedule(
  entry: Entry & Pick<Transaction, 'categoryId' | 'note'>
): Promise<EntryRule | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM recurring_rules WHERE active = 1 AND type = ? AND account_id = ? AND to_account_id IS ?
       AND category_id IS ? AND amount_minor = ? AND lower(trim(note)) = lower(?) LIMIT 1`,
    [
      entry.type,
      entry.accountId,
      entry.toAccountId ?? null,
      entry.categoryId ?? null,
      entry.amountMinor,
      entry.note.trim(),
    ]
  );
  return row ? getEntryRule(row.id) : null;
}
