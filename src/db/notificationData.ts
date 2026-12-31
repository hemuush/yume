import { getDb } from './client';
import type { AppDb } from './dbTypes';
import type { AccountRow, RecurringRuleRow } from './rows';
import { getAccountFlow } from './accountFlow';
import { getCorrectedMinor } from './correctedMinor';
import { getCardCycle } from './cardBill';
import { dueDateFor, nextStatementDate, openCardBills } from '@/lib/cardCycle';
import { PAYMENT_PLAN_DAYS, type AttentionItem, type PlanLoan } from '@/lib/notificationPlan';
import { addDaysToIsoDate, createdLocalDate, dayOfIsoDate, toLocalIsoDate } from '@/lib/date';
import { investRole, investRuleTitle } from '@/lib/investment';
import { runDates } from '@/lib/recurrence';
import { getHideSensitiveAmounts } from './settings';

/** Keeps out savings accounts and every category in a family that holds a private one. Aliases: a, c. */
const NOT_SENSITIVE = `AND a.type <> 'savings' AND c.id IS NOT NULL
    AND (c.parent_id IS NULL OR EXISTS (SELECT 1 FROM categories parent WHERE parent.id = c.parent_id))
    AND NOT EXISTS (
    SELECT 1 FROM categories hidden WHERE hidden.is_sensitive = 1
    AND COALESCE(hidden.parent_id, hidden.id) = COALESCE(c.parent_id, c.id)
  )`;

type ScheduleRow = RecurringRuleRow & {
  category_name: string | null;
  currency: string;
  from_name: string;
  from_tracked: number;
  to_name: string | null;
  to_tracked: number | null;
};

/** Active rules on accounts and categories still in use; with savings hidden, only ones that say nothing about them. */
function listActiveSchedule(db: AppDb, hideSensitive: boolean): Promise<ScheduleRow[]> {
  return db.getAllAsync<ScheduleRow>(
    `SELECT r.*, c.name AS category_name, a.currency AS currency, a.name AS from_name, a.tracked AS from_tracked,
       b.name AS to_name, b.tracked AS to_tracked
     FROM recurring_rules r JOIN accounts a ON a.id = r.account_id LEFT JOIN accounts b ON b.id = r.to_account_id
     LEFT JOIN categories c ON c.id = r.category_id
     WHERE r.active = 1 AND a.archived = 0 AND (
       (r.type = 'transfer' AND b.archived = 0 ${hideSensitive ? "AND a.type <> 'savings' AND b.type <> 'savings'" : ''})
       OR (r.type <> 'transfer' AND c.archived = 0
         AND (c.parent_id IS NULL OR EXISTS (SELECT 1 FROM categories parent WHERE parent.id = c.parent_id AND parent.archived = 0))
         ${hideSensitive ? NOT_SENSITIVE : ''})
     ) ORDER BY r.next_run_date, r.id`
  );
}

/** What the app calls a scheduled entry: a transfer by where the money goes, anything else by its note or category. */
function scheduleLabel(r: ScheduleRow): string {
  if (r.type !== 'transfer') return r.note.trim() || r.category_name || 'Scheduled entry';
  const to = r.to_name ?? '';
  const tracked = new Set<string>();
  if (r.from_tracked) tracked.add(r.account_id);
  if (r.to_tracked && r.to_account_id) tracked.add(r.to_account_id);
  const role = investRole({ type: r.type, accountId: r.account_id, toAccountId: r.to_account_id }, tracked);
  return role ? investRuleTitle(role, r.from_name, to) : `${r.from_name} → ${to}`;
}

/** Every run of a rule up to the end of the payment plan; a one-off amount belongs to the next one alone. */
function scheduledRuns(r: ScheduleRow, today: string): { date: string; amountMinor: number }[] {
  return runDates(
    {
      nextRunDate: r.next_run_date,
      scheduledDate: r.scheduled_date,
      frequency: r.frequency,
      intervalCount: r.interval_count,
      anchorDay: r.anchor_day ?? dayOfIsoDate(r.scheduled_date ?? r.next_run_date),
      endDate: r.end_date,
    },
    addDaysToIsoDate(today, PAYMENT_PLAN_DAYS)
  ).map((date, i) => ({
    date,
    amountMinor: i === 0 ? (r.next_amount_minor ?? r.amount_minor) : r.amount_minor,
  }));
}

/**
 * Scheduled expenses and transfers in the payment plan, and outstanding dated refund expectations. No forecasted cash
 * is posted.
 */
export async function listReminderAttention(today: string, recurring: boolean, refunds: boolean) {
  const db = await getDb();
  const hideSensitive = await getHideSensitiveAmounts();
  const privacy = hideSensitive ? NOT_SENSITIVE : '';
  const items: AttentionItem[] = [];
  if (recurring) {
    for (const rule of await listActiveSchedule(db, hideSensitive)) {
      if (rule.type === 'income') continue;
      const ahead = scheduledRuns(rule, today).filter((run) => run.date > today);
      // One that runs every few days is only announced once at a time, or it would be said every morning.
      const often = rule.frequency === 'daily' && rule.interval_count < 7;
      for (const run of often ? ahead.slice(0, 1) : ahead)
        items.push({
          kind: 'bill',
          id: rule.id,
          label: scheduleLabel(rule),
          ...run,
          currency: rule.currency,
          ...(rule.type === 'transfer' ? { transfer: true } : {}),
        });
    }
  }
  if (refunds) {
    const rows = await db.getAllAsync<{
      id: string;
      label: string;
      date: string;
      amountMinor: number;
      currency: string;
    }>(
      `SELECT r.id, COALESCE(NULLIF(trim(p.note), ''), c.name, 'Purchase') AS label, r.due_date AS date,
         r.expected_amount_minor - COALESCE(SUM(t.amount_minor), 0) AS amountMinor, a.currency AS currency
       FROM refund_expectations r JOIN transactions p ON p.id = r.transaction_id JOIN accounts a ON a.id = p.account_id LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN refund_receipts rr ON rr.expectation_id = r.id LEFT JOIN transactions t ON t.id = rr.transaction_id
       WHERE r.closed = 0 AND r.due_date BETWEEN ? AND ? ${privacy} GROUP BY r.id
       HAVING r.expected_amount_minor > COALESCE(SUM(t.amount_minor), 0)`,
      [addDaysToIsoDate(today, -3), addDaysToIsoDate(today, 13)]
    );
    items.push(...rows.map((row) => ({ ...row, kind: 'refund' as const })));
  }
  // Combine all wishes due on one day. Product names and amounts never leave the database.
  const dates = await db.getAllAsync<{ date: string }>(
    `SELECT DISTINCT p.reminder_date date
    FROM wish_preferences p JOIN wishlist_items w ON w.goal_id=p.goal_id
    JOIN savings_goals g ON g.id=p.goal_id WHERE p.reminder_date>=? AND w.purchase_id IS NULL AND g.archived=0`,
    [today]
  );
  for (const row of dates) items.push({ kind: 'wish', date: row.date, id: 'wishlist', label: '' });
  return items;
}

/**
 * "Confirm first" entries through the payment plan, one item for each run not yet recorded or skipped. The next run
 * date stays put until one is answered, so every run since it is still waiting.
 */
export async function listEntriesToRecord(today: string): Promise<AttentionItem[]> {
  const db = await getDb();
  const rules = await listActiveSchedule(db, await getHideSensitiveAmounts());
  return rules
    .filter((rule) => rule.posting_mode === 'confirm' || rule.held_date === rule.next_run_date)
    .flatMap((rule) =>
      scheduledRuns(rule, today).map((run) => ({
        kind: 'record' as const,
        id: rule.id,
        label: scheduleLabel(rule),
        ...run,
        currency: rule.currency,
        ...(rule.type === 'income' ? { income: true } : {}),
      }))
    );
}

/**
 * Credit card bills through the payment plan, for cards with a statement day and a due day. A bill is listed with what is
 * left to pay. For a card that owes anything now, the later due days follow without an amount: more is likely to be billed.
 */
export async function listCardBillsDue(today: string): Promise<AttentionItem[]> {
  const db = await getDb();
  const cards = await db.getAllAsync<AccountRow>(
    `SELECT * FROM accounts WHERE type = 'credit_card' AND archived = 0
       AND statement_day IS NOT NULL AND due_day IS NOT NULL ORDER BY created_at, id`
  );
  const until = addDaysToIsoDate(today, PAYMENT_PLAN_DAYS);
  const items: AttentionItem[] = [];
  for (const row of cards) {
    const cycle = await getCardCycle(
      {
        id: row.id,
        name: row.name,
        type: row.type,
        currency: row.currency,
        openingBalanceMinor: row.opening_balance_minor,
        statementDay: row.statement_day,
        dueDay: row.due_day,
        minDueBp: row.min_due_bp,
        minDueFloorMinor: row.min_due_floor_minor,
        createdAt: row.created_at,
      },
      today
    );
    if (!cycle) continue;
    const base = { kind: 'card' as const, id: row.id, label: row.name, currency: row.currency };
    // As a bill carried past the next statement: one whose minimum was paid isn't late, and nothing is claimed about one
    // due before the card was added here.
    const minimumPaid = !cycle.carried && !!cycle.minimumMinor && cycle.leftMinimumMinor === 0;
    const bills = openCardBills([cycle]).map(({ dueDate, leftToPayMinor }) => ({ dueDate, leftToPayMinor }));
    // An old debt with nothing new on it is on this statement too, and its due day is the next one to remind of.
    if (cycle.leftToPayMinor > 0 && !bills.some((bill) => bill.dueDate === cycle.dueDate))
      bills.push({ dueDate: cycle.dueDate, leftToPayMinor: cycle.leftToPayMinor });
    for (const bill of bills) {
      const neverLate = minimumPaid || bill.dueDate < createdLocalDate(row.created_at);
      items.push({
        ...base,
        date: bill.dueDate,
        amountMinor: bill.leftToPayMinor,
        ...(neverLate ? { neverLate } : {}),
      });
    }
    const [flow, corrected] = await Promise.all([
      getAccountFlow(row.id, { end: today }),
      getCorrectedMinor(row.id, today, today),
    ]);
    if (row.opening_balance_minor + flow.inMinor - flow.outMinor + corrected.before >= 0) continue;
    for (let statement = cycle.cycleEnd; ; statement = nextStatementDate(row.statement_day!, statement)) {
      const date = dueDateFor(row.due_day!, statement);
      if (date > until) break;
      items.push({ ...base, date });
    }
  }
  return items;
}

/**
 * For planNotifications: every unpaid installment of each non-closed borrowed loan that is late or due within the
 * payment plan, and its next one however far off that is.
 */
export async function listLoansDue(today: string = toLocalIsoDate(new Date())): Promise<PlanLoan[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    counterparty: string;
    due_date: string;
    emi_amount_minor: number;
  }>(
    `SELECT l.id AS id, l.counterparty AS counterparty, p.due_date AS due_date, p.emi_amount_minor AS emi_amount_minor
     FROM loans l
     JOIN loan_payments p ON p.loan_id = l.id AND p.status IN ('pending', 'overdue')
     WHERE l.direction = 'borrowed' AND l.status != 'closed'
       AND (p.due_date <= ? OR p.installment_number = (
         SELECT MIN(q.installment_number) FROM loan_payments q
         WHERE q.loan_id = l.id AND q.status IN ('pending', 'overdue') AND q.due_date >= ?
       ))
     ORDER BY p.due_date, l.id`,
    [addDaysToIsoDate(today, PAYMENT_PLAN_DAYS), today]
  );
  return rows.map((r) => ({
    id: r.id,
    counterparty: r.counterparty,
    dueDate: r.due_date,
    emiMinor: r.emi_amount_minor,
  }));
}

/** Whether a standalone entry was logged on this date. Loan bookkeeping and rule-linked entries don't count. */
export async function hasLoggedOn(dateIso: string): Promise<boolean> {
  const db = await getDb();
  // The plus keeps SQLite on the day's entries, not the index on loans (nearly every entry has none).
  const row = await db.getFirstAsync<{ logged: number }>(
    `SELECT 1 AS logged FROM transactions t WHERE t.date = ? AND t.rule_id IS NULL
       AND t.loan_payment_id IS NULL AND +t.loan_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM loan_payments p WHERE p.transaction_id = t.id) LIMIT 1`,
    [dateIso]
  );
  return row != null;
}
