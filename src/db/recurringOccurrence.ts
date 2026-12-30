import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { getDb } from './client';
import {
  followAnnualBillOn,
  nextBillPayment,
  readBillGoalOn,
  restoreBillGoalOn,
  spendAnnualBillMoneyOn,
  type BillGoalState,
} from './annualBills';
import { assertActiveRuleTargets } from './transactionRules';
import type { RecurringRuleRow, TransactionRow } from './rows';
import { advanceDate } from '@/lib/recurrence';
import { assertValidIsoDate, dayOfIsoDate, toLocalIsoDate } from '@/lib/date';
import {
  assertEditableTransactionOn,
  assertValidTransactionInput,
  insertTransactionRow,
  checkOverspendForNewTransaction,
  type CreateTransactionInput,
} from './ledger';
import { rebuildAttentionNotificationsAfterCommit, rebuildNotificationsAfterCommit } from './afterCommit';
import { found } from './found';
import { rearmBudgetAlerts } from './spendAlerts';

type Change =
  | { kind: 'skip' }
  | { kind: 'change'; date: string; amountMinor: number }
  | { kind: 'confirm'; date: string; amountMinor: number };

/** What undoing a recorded, skipped or changed occurrence needs: the schedule before and after, and the entry it made. */
export interface OccurrenceUndo {
  ruleId: string;
  before: RecurringRuleRow;
  after: RecurringRuleRow;
  entryId: string | null;
  /** A yearly bill's goal, which paying or moving the bill changes too. */
  goal?: { before: BillGoalState | null; after: BillGoalState | null };
}

/** Compare-and-set against the occurrence shown to the user; never silently act on a newer cycle. */
export async function changeNextOccurrence(
  ruleId: string,
  expectedDate: string,
  change: Change
): Promise<OccurrenceUndo> {
  if (change.kind !== 'skip') {
    assertValidIsoDate(change.date);
    if (
      !Number.isSafeInteger(change.amountMinor) ||
      change.amountMinor <= 0 ||
      change.amountMinor > MAX_AMOUNT_MINOR
    )
      throw new Error('Enter a valid amount.');
    if (change.kind === 'confirm' && change.date > toLocalIsoDate(new Date()))
      throw new Error('Choose today or an earlier payment date.');
  }
  const db = await getDb();
  const rule = await db.getFirstAsync<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [
    ruleId,
  ]);
  if (!rule?.active || rule.next_run_date !== expectedDate)
    throw new Error('This occurrence has changed. Close and reopen it.');
  let input: CreateTransactionInput | null = null;
  if (change.kind === 'confirm') {
    input = {
      type: rule.type,
      accountId: rule.account_id,
      toAccountId: rule.to_account_id,
      categoryId: rule.category_id,
      amountMinor: change.amountMinor,
      date: change.date,
      note: rule.note,
      paymentMode: rule.payment_mode as CreateTransactionInput['paymentMode'],
      ruleId: rule.id,
    };
    await assertValidTransactionInput(input);
  }
  const next = advanceDate(
    rule.scheduled_date ?? rule.next_run_date,
    rule.frequency,
    // At least 1, as everywhere else a rule is stepped: 0 would leave this occurrence due after recording it.
    Math.max(1, rule.interval_count),
    rule.anchor_day ?? dayOfIsoDate(rule.scheduled_date ?? rule.next_run_date)
  );
  if (
    change.kind === 'change' &&
    (change.date < rule.next_run_date ||
      change.date >= next ||
      (rule.end_date && change.date > rule.end_date))
  )
    throw new Error(
      'Postpone within this cycle, before the following occurrence and end date. Skip this occurrence if it is no longer needed.'
    );
  let entryId: string | null = null;
  let after: RecurringRuleRow | null = null;
  let goalBefore: BillGoalState | null = null;
  let goalAfter: BillGoalState | null = null;
  await db.withTransactionAsync(async (tx) => {
    const live = await tx.getFirstAsync<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [
      ruleId,
    ]);
    if (!live || JSON.stringify(live) !== JSON.stringify(rule))
      throw new Error('This entry changed while you were editing. Close and reopen it.');
    goalBefore = await readBillGoalOn(tx, ruleId);
    if (change.kind === 'change') {
      await tx.runAsync(
        'UPDATE recurring_rules SET next_run_date = ?, next_amount_minor = ?, scheduled_date = ? WHERE id = ?',
        [
          change.date,
          // Only a different amount is kept: a date-only move must still follow a later edit of the rule's amount.
          change.amountMinor === rule.amount_minor ? null : change.amountMinor,
          rule.scheduled_date ?? rule.next_run_date,
          ruleId,
        ]
      );
      await followAnnualBillOn(tx, ruleId, nextBillPayment(rule), {
        amountMinor: change.amountMinor,
        date: change.date,
      });
    } else {
      if (input) {
        await assertValidTransactionInput(input, tx);
        await assertActiveRuleTargets(tx, input);
        entryId = await insertTransactionRow(tx, input);
      }
      await tx.runAsync(
        'UPDATE recurring_rules SET next_run_date = ?, active = ?, next_amount_minor = NULL, scheduled_date = NULL WHERE id = ?',
        [next, rule.end_date && next > rule.end_date ? 0 : 1, ruleId]
      );
      // Skipping keeps what was set aside: nothing was paid with it.
      if (input) await spendAnnualBillMoneyOn(tx, ruleId, input.amountMinor);
      if (!(rule.end_date && next > rule.end_date))
        await followAnnualBillOn(tx, ruleId, nextBillPayment(rule), {
          amountMinor: rule.amount_minor,
          date: next,
        });
    }
    after = await tx.getFirstAsync<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [ruleId]);
    goalAfter = await readBillGoalOn(tx, ruleId);
  });
  if (input) await checkOverspendForNewTransaction(input);
  await rebuildAttentionNotificationsAfterCommit('recurringAlerts');
  return {
    ruleId,
    before: rule,
    after: found<RecurringRuleRow>(after, 'scheduled entry'),
    entryId,
    goal: { before: goalBefore, after: goalAfter },
  };
}

/**
 * Undoes `changeNextOccurrence`: the schedule is put back column for column (its due date, its real day of the month,
 * a one-off date or amount, and whether it had ended), and the entry it recorded goes. Refused once the schedule has
 * moved on since; an entry already deleted, or linked to something since, is left as it is or refuses the undo.
 */
export async function undoOccurrenceChange(undo: OccurrenceUndo): Promise<void> {
  const db = await getDb();
  const removed: TransactionRow[] = [];
  await db.withTransactionAsync(async (tx) => {
    const live = await tx.getFirstAsync<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [
      undo.ruleId,
    ]);
    if (!live || JSON.stringify(live) !== JSON.stringify(undo.after))
      throw new Error('This schedule has changed since.');
    if (undo.entryId && (await tx.getFirstAsync('SELECT 1 FROM transactions WHERE id = ?', [undo.entryId]))) {
      removed.push(await assertEditableTransactionOn(tx, undo.entryId));
      await tx.runAsync('DELETE FROM transactions WHERE id = ?', [undo.entryId]);
    }
    const { before } = undo;
    await tx.runAsync(
      'UPDATE recurring_rules SET next_run_date = ?, active = ?, anchor_day = ?, next_amount_minor = ?, scheduled_date = ? WHERE id = ?',
      [
        before.next_run_date,
        before.active,
        before.anchor_day ?? null,
        before.next_amount_minor ?? null,
        before.scheduled_date ?? null,
        undo.ruleId,
      ]
    );
    if (undo.goal) await restoreBillGoalOn(tx, undo.goal.before, undo.goal.after);
  });
  if (removed.length > 0) await rearmBudgetAlerts(removed);
  await rebuildNotificationsAfterCommit();
}
