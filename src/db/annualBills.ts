import { getDb, type AppDb } from './client';
import { newId } from '@/lib/id';
import { assertReservableAccount } from './goalReservations';
import { recordGoalActivity } from './goalHistory';
import { nextGoalColor } from './goalSeat';
import { goalIconFor } from '@/lib/goalLook';
import { assertValidIsoDate, parseLocalIsoDate } from '@/lib/date';
export function annualPreparation(
  amountMinor: number,
  reservedMinor: number,
  dueDate: string,
  today: string
) {
  assertValidIsoDate(dueDate);
  assertValidIsoDate(today);
  if (![amountMinor, reservedMinor].every(Number.isSafeInteger) || amountMinor <= 0 || reservedMinor < 0)
    throw new Error('Invalid annual preparation amount.');
  const due = parseLocalIsoDate(dueDate),
    now = parseLocalIsoDate(today);
  const months = Math.max(
    1,
    (due.getFullYear() - now.getFullYear()) * 12 +
      due.getMonth() -
      now.getMonth() +
      (due.getDate() > now.getDate() ? 1 : 0)
  );
  const remainingMinor = Math.max(0, amountMinor - reservedMinor);
  return {
    remainingMinor,
    perMonthMinor: Math.ceil(remainingMinor / months),
    months,
    overdue: dueDate < today,
  };
}
export async function getAnnualBillGoal(ruleId: string) {
  return (await getDb()).getFirstAsync<{
    id: string;
    name: string;
    reserved_amount_minor: number;
    archived: number;
    target_amount_minor?: number;
    target_date?: string | null;
  }>(
    `SELECT g.id, g.name, g.reserved_amount_minor, g.archived, g.target_amount_minor, g.target_date FROM annual_bill_goals b JOIN savings_goals g ON g.id = b.goal_id WHERE b.rule_id = ?`,
    [ruleId]
  );
}
export async function prepareAnnualBill(
  ruleId: string,
  choice: { goalId: string } | { accountId: string }
): Promise<string> {
  let goalId = '';
  await (
    await getDb()
  ).withTransactionAsync(async (db) => {
    const rule = await db.getFirstAsync<{
      type: string;
      frequency: string;
      active: number;
      amount_minor: number;
      next_amount_minor: number | null;
      next_run_date: string;
      end_date: string | null;
      note: string;
      category_name: string;
      currency: string;
    }>(
      `SELECT r.*, c.name AS category_name, a.currency FROM recurring_rules r JOIN accounts a ON a.id = r.account_id LEFT JOIN categories c ON c.id = r.category_id WHERE r.id = ?`,
      [ruleId]
    );
    if (
      !rule ||
      !rule.active ||
      rule.type !== 'expense' ||
      rule.frequency !== 'yearly' ||
      (rule.end_date && rule.next_run_date > rule.end_date)
    )
      throw new Error('Choose a running yearly expense with a next payment.');
    const current = await db.getFirstAsync<{ goal_id: string }>(
      'SELECT goal_id FROM annual_bill_goals WHERE rule_id = ?',
      [ruleId]
    );
    if (current)
      throw new Error('This bill already has a preparation goal. Unlink it before choosing another.');
    if ('goalId' in choice) {
      const goal = await db.getFirstAsync<{
        reserve_account: number;
        archived: number;
        linked_account_id: string | null;
      }>('SELECT reserve_account, archived, linked_account_id FROM savings_goals WHERE id = ?', [
        choice.goalId,
      ]);
      if (!goal?.reserve_account || goal.archived || !goal.linked_account_id)
        throw new Error('Choose an active reservation goal.');
      await assertReservableAccount(db, goal.linked_account_id);
      goalId = choice.goalId;
    } else {
      await assertReservableAccount(db, choice.accountId);
      goalId = newId();
      const name = `Prepare: ${rule.note || rule.category_name || 'Annual bill'}`;
      await db.runAsync(
        `INSERT INTO savings_goals (id, name, target_amount_minor, target_date, linked_account_id, reserve_account, icon, color) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          goalId,
          name,
          // The payment being prepared for: a one-off amount set for it counts, as the bill's own card shows.
          rule.next_amount_minor ?? rule.amount_minor,
          rule.next_run_date,
          choice.accountId,
          goalIconFor(name),
          await nextGoalColor(db),
        ]
      );
    }
    const funding = await db.getFirstAsync<{ currency: string }>(
      'SELECT a.currency FROM savings_goals g JOIN accounts a ON a.id = g.linked_account_id WHERE g.id = ?',
      [goalId]
    );
    if (funding?.currency !== rule.currency)
      throw new Error('The bill and preparation account must use the same currency.');
    const used = await db.getFirstAsync('SELECT rule_id FROM annual_bill_goals WHERE goal_id = ?', [goalId]);
    if (used) throw new Error('This goal already prepares another annual bill.');
    await db.runAsync('INSERT INTO annual_bill_goals (rule_id, goal_id) VALUES (?, ?)', [ruleId, goalId]);
  });
  return goalId;
}
export async function unlinkAnnualBill(ruleId: string): Promise<void> {
  await (await getDb()).runAsync('DELETE FROM annual_bill_goals WHERE rule_id = ?', [ruleId]);
}

/** The payment a bill is waiting for: what it will cost and when. */
export interface BillPayment {
  amountMinor: number;
  date: string;
}

export const nextBillPayment = (rule: {
  amount_minor: number;
  next_amount_minor?: number | null;
  next_run_date: string;
}): BillPayment => ({ amountMinor: rule.next_amount_minor ?? rule.amount_minor, date: rule.next_run_date });

/**
 * Keeps a bill's goal in step when the bill's next payment changes. Only what still matched the bill moves: a target or
 * date the person chose for the goal themselves stays (the bill's card offers to match it). Runs inside the caller's
 * transaction, with the change to the bill.
 */
export async function followAnnualBillOn(
  db: AppDb,
  ruleId: string,
  before: BillPayment,
  after: BillPayment
): Promise<void> {
  if (before.amountMinor === after.amountMinor && before.date === after.date) return;
  await db.runAsync(
    `UPDATE savings_goals SET
       target_amount_minor = CASE WHEN target_amount_minor = ? THEN ? ELSE target_amount_minor END,
       target_date = CASE WHEN target_date = ? THEN ? ELSE target_date END
     WHERE id = (SELECT goal_id FROM annual_bill_goals WHERE rule_id = ?)`,
    [before.amountMinor, after.amountMinor, before.date, after.date, ruleId]
  );
}

/**
 * The bill was paid: what was set aside for it, up to what was paid, is released, and the release shows in the goal's
 * history. Anything more stays for the next one. Runs inside the transaction that records the payment.
 */
export async function spendAnnualBillMoneyOn(db: AppDb, ruleId: string, paidMinor: number): Promise<void> {
  const goal = await db.getFirstAsync<{ id: string; reserved_amount_minor: number }>(
    `SELECT g.id, g.reserved_amount_minor FROM annual_bill_goals b JOIN savings_goals g ON g.id = b.goal_id
     WHERE b.rule_id = ? AND g.reserve_account = 1`,
    [ruleId]
  );
  const used = goal ? Math.min(goal.reserved_amount_minor, paidMinor) : 0;
  if (!goal || used <= 0) return;
  const left = goal.reserved_amount_minor - used;
  await db.runAsync('UPDATE savings_goals SET reserved_amount_minor = ? WHERE id = ?', [left, goal.id]);
  await recordGoalActivity(db, goal.id, -used, left, 'reservation');
}

/** A linked goal as it stood before and after a bill's payment or move, so an undo can put it back. */
export interface BillGoalState {
  id: string;
  reserved_amount_minor: number;
  target_amount_minor: number;
  target_date: string | null;
  /** The last line of the goal's history at that moment. */
  lastActivity: number;
}

export async function readBillGoalOn(db: AppDb, ruleId: string): Promise<BillGoalState | null> {
  return db.getFirstAsync<BillGoalState>(
    `SELECT g.id, g.reserved_amount_minor, g.target_amount_minor, g.target_date,
       COALESCE((SELECT MAX(rowid) FROM goal_activity WHERE goal_id = g.id), 0) AS lastActivity
     FROM annual_bill_goals b JOIN savings_goals g ON g.id = b.goal_id WHERE b.rule_id = ?`,
    [ruleId]
  );
}

/** Puts the goal back, with the history lines made since. Left alone if the goal has changed again. */
export async function restoreBillGoalOn(
  db: AppDb,
  before: BillGoalState | null,
  after: BillGoalState | null
): Promise<void> {
  if (!before || !after || before.id !== after.id) return;
  const changed = await db.getFirstAsync<{ same: number }>(
    `SELECT 1 AS same FROM savings_goals g WHERE g.id = ? AND g.reserved_amount_minor = ? AND g.target_amount_minor = ?
       AND g.target_date IS ?
       AND COALESCE((SELECT MAX(rowid) FROM goal_activity WHERE goal_id = g.id), 0) = ?`,
    [after.id, after.reserved_amount_minor, after.target_amount_minor, after.target_date, after.lastActivity]
  );
  if (!changed) return;
  await db.runAsync(
    'UPDATE savings_goals SET reserved_amount_minor = ?, target_amount_minor = ?, target_date = ? WHERE id = ?',
    [before.reserved_amount_minor, before.target_amount_minor, before.target_date, before.id]
  );
  await db.runAsync('DELETE FROM goal_activity WHERE goal_id = ? AND rowid > ?', [
    before.id,
    before.lastActivity,
  ]);
}

/** Sets a linked goal's target and date to the bill's next payment, when the person asks for it. */
export async function matchGoalToAnnualBill(ruleId: string): Promise<void> {
  await (
    await getDb()
  ).withTransactionAsync(async (db) => {
    const rule = await db.getFirstAsync<{
      amount_minor: number;
      next_amount_minor: number | null;
      next_run_date: string;
    }>('SELECT amount_minor, next_amount_minor, next_run_date FROM recurring_rules WHERE id = ?', [ruleId]);
    if (!rule) throw new Error('This scheduled entry no longer exists.');
    const next = nextBillPayment(rule);
    await db.runAsync(
      `UPDATE savings_goals SET target_amount_minor = ?, target_date = ?
       WHERE id = (SELECT goal_id FROM annual_bill_goals WHERE rule_id = ?)`,
      [next.amountMinor, next.date, ruleId]
    );
  });
}
