import { found } from './found';
import { BudgetRow } from './rows';
import { getDb } from './client';
import { newId } from '@/lib/id';
import { captureRow, restoreRow, RowSnapshot } from './undoSnapshot';
import { Budget } from '@/types';
import { rebuildNotificationsAfterCommit } from './afterCommit';
import { periodMonthOf, rowToBudget } from './budgetList';
import { addQueuedAlerts, getAlertQueue } from './settings';
import type { QueuedAlert } from '@/lib/notificationPlan';

export * from './budgetList';

export interface BudgetInput {
  categoryId: string;
  limitAmountMinor: number;
  rollover: boolean;
  /** Defaults to the current month — only ever overridden by "continue this budget" carrying last month's category forward. */
  periodMonth?: string;
}

export async function createBudget(input: BudgetInput): Promise<Budget> {
  if (!Number.isSafeInteger(input.limitAmountMinor) || input.limitAmountMinor <= 0) {
    throw new Error('Monthly limit must be a positive amount');
  }
  const db = await getDb();
  const periodMonth = input.periodMonth ?? periodMonthOf();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodMonth)) throw new Error('Pick a valid budget month');
  const id = newId();
  let created: Budget | null = null;
  await db.withTransactionAsync(async (tx) => {
    const category = await tx.getFirstAsync<{ kind: string; archived: number }>(
      'SELECT kind, archived FROM categories WHERE id = ?',
      [input.categoryId]
    );
    if (!category || category.kind !== 'expense' || category.archived)
      throw new Error('Choose an active expense category for this budget.');
    const existing = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM budgets WHERE category_id = ? AND period_month = ?',
      [input.categoryId, periodMonth]
    );
    if (existing) {
      throw new Error(
        'This category already has a budget for this month. Edit it instead of adding another.'
      );
    }
    await tx.runAsync(
      'INSERT INTO budgets (id, category_id, period_month, limit_amount_minor, rollover) VALUES (?, ?, ?, ?, ?)',
      [id, input.categoryId, periodMonth, input.limitAmountMinor, input.rollover ? 1 : 0]
    );
    const row = await tx.getFirstAsync<BudgetRow>('SELECT * FROM budgets WHERE id = ?', [id]);
    created = rowToBudget(found(row, 'budget'));
  });
  return created!;
}

export async function updateBudget(
  id: string,
  input: { limitAmountMinor: number; rollover: boolean }
): Promise<void> {
  if (!Number.isSafeInteger(input.limitAmountMinor) || input.limitAmountMinor <= 0) {
    throw new Error('Monthly limit must be a positive amount');
  }
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    if (!(await tx.getFirstAsync('SELECT id FROM budgets WHERE id = ?', [id])))
      throw new Error('This budget no longer exists.');
    // A limit typed in by hand is the new limit for good; saving it unchanged keeps what was moved this month.
    await tx.runAsync(
      `UPDATE budgets SET moved_minor = CASE WHEN limit_amount_minor = ? THEN moved_minor ELSE 0 END,
         limit_amount_minor = ?, rollover = ? WHERE id = ?`,
      [input.limitAmountMinor, input.limitAmountMinor, input.rollover ? 1 : 0, id]
    );
  });
  // A queued "almost used up" alert has to follow the new limit.
  void rebuildNotificationsAfterCommit();
}

/** Alerts still to be shown for a deleted budget, for its undo: each is sent once a month, so a lost one never returns. */
const alertsToRestore = new WeakMap<RowSnapshot, QueuedAlert[]>();

/** Permanently removes one month's budget row — single row, no cascade, so instant-delete + undo like a transaction. */
export async function deleteBudget(id: string): Promise<RowSnapshot> {
  const db = await getDb();
  let snapshot: RowSnapshot | null = null;
  await db.withTransactionAsync(async (tx) => {
    const captured = await captureRow(tx, 'budgets', id);
    if (!captured) throw new Error('This budget is already deleted.');
    await tx.runAsync('DELETE FROM budgets WHERE id = ?', [id]);
    snapshot = captured;
  });
  const deleted = snapshot as unknown as RowSnapshot;
  const queue = await getAlertQueue().catch(() => []);
  const waiting = queue.filter(
    (a) =>
      a.source?.kind === 'budget' &&
      a.source.budgetId === id &&
      !(a.scheduledFor && new Date(a.scheduledFor).getTime() <= Date.now())
  );
  if (waiting.length > 0) alertsToRestore.set(deleted, waiting);
  void rebuildNotificationsAfterCommit();
  return deleted;
}

/** Undoes `deleteBudget` — re-inserts the exact row, never a fresh one, and puts back its alerts still to be shown. */
export async function restoreBudget(snapshot: RowSnapshot): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const replacement = await tx.getFirstAsync(
      'SELECT id FROM budgets WHERE category_id = ? AND period_month = ?',
      [snapshot.row.category_id, snapshot.row.period_month]
    );
    if (replacement)
      throw new Error(
        'This category has another budget for this month now, so the deleted one wasn’t put back.'
      );
    await restoreRow(tx, snapshot);
  });
  const alerts = alertsToRestore.get(snapshot);
  if (!alerts) return;
  try {
    // The delete took their notifications down, so they wait for a time again.
    await addQueuedAlerts(
      alerts.map(({ scheduledFor: _at, scheduledNotificationId: _id, ...alert }) => alert)
    );
    alertsToRestore.delete(snapshot);
  } catch (e) {
    console.warn('A budget alert could not be put back after undoing a delete:', e);
  }
  void rebuildNotificationsAfterCommit();
}
