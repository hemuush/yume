import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { getDb } from './client';
import { followAnnualBillOn, nextBillPayment, spendAnnualBillMoneyOn } from './annualBills';
import { assertActiveRuleTargets } from './transactionRules';
import type { RecurringRuleRow } from './rows';
import { advanceDate } from '@/lib/recurrence';
import { assertValidIsoDate, dayOfIsoDate, toLocalIsoDate } from '@/lib/date';
import {
  assertValidTransactionInput,
  insertTransactionRow,
  checkOverspendForNewTransaction,
  type CreateTransactionInput,
} from './ledger';
import { rebuildAttentionNotificationsAfterCommit } from './afterCommit';

type Change =
  | { kind: 'skip' }
  | { kind: 'change'; date: string; amountMinor: number }
  | { kind: 'confirm'; date: string; amountMinor: number };

/** Compare-and-set against the occurrence shown to the user; never silently act on a newer cycle. */
export async function changeNextOccurrence(
  ruleId: string,
  expectedDate: string,
  change: Change
): Promise<void> {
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
  await db.withTransactionAsync(async (tx) => {
    const live = await tx.getFirstAsync<RecurringRuleRow>('SELECT * FROM recurring_rules WHERE id = ?', [
      ruleId,
    ]);
    if (!live || JSON.stringify(live) !== JSON.stringify(rule))
      throw new Error('This entry changed while you were editing. Close and reopen it.');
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
        await insertTransactionRow(tx, input);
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
  });
  if (input) await checkOverspendForNewTransaction(input);
  await rebuildAttentionNotificationsAfterCommit('recurringAlerts');
}
