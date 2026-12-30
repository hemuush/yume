import { getDb, type AppDb } from './client';
import { newId } from '@/lib/id';
import { BUDGETS_CARRIED_KEY, periodMonthOf } from './budgetList';
import { getBudgetNudgesSent } from './settings';

/** Budgets older than this are not brought back: after a year away they say little about today. */
const MAX_MONTHS_BACK = 12;

const monthIndex = (periodMonth: string) => {
  const [y, m] = periodMonth.split('-').map(Number);
  return y * 12 + m - 1;
};
const monthAt = (index: number) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;

/**
 * Whether a budget of this month was deleted, as far as anything still shows it: an alert was sent for a budget that is
 * gone. A deleted budget leaves no other trace, so for the rest nothing is assumed.
 */
async function hadDeletedBudget(tx: AppDb, periodMonth: string, nudges: string[]): Promise<boolean> {
  for (const key of nudges) {
    const [budgetId, month] = key.split(':');
    if (month !== periodMonth) continue;
    if (!(await tx.getFirstAsync('SELECT id FROM budgets WHERE id = ?', [budgetId]))) return true;
  }
  return false;
}

/**
 * Budgets carry on until they are stopped: on a new month every budget of the last month is copied into it, once.
 * The month that was done is remembered, so a budget deleted afterwards stays deleted, and the month after copies only
 * what was left then. Months in which Yume was never opened are filled too, so a rolling budget keeps its run.
 * Existing rows are never changed. Resolves to how many were added.
 */
export async function carryBudgetsForward(periodMonth: string = periodMonthOf()): Promise<number> {
  const db = await getDb();
  const readDone = 'SELECT value FROM settings WHERE key = ?';
  const isDone = (value: string | undefined) => {
    const done = value?.slice(0, 7);
    if (!done) return false;
    // A step back over midnight or a time zone must not redo a month; a clock that was far ahead must not stop it for good.
    const ahead = monthIndex(done) - monthIndex(periodMonth);
    return ahead === 0 || ahead === 1;
  };
  // Nearly every call ends here, without a write.
  if (isDone((await db.getFirstAsync<{ value: string }>(readDone, [BUDGETS_CARRIED_KEY]))?.value)) return 0;

  // Read before the transaction, which must not wait for another reader.
  const nudges = await getBudgetNudgesSent().catch(() => []);
  let added = 0;
  await db.withTransactionAsync(async (tx) => {
    const stored = (await tx.getFirstAsync<{ value: string }>(readDone, [BUDGETS_CARRIED_KEY]))?.value;
    if (isDone(stored)) return;
    const target = monthIndex(periodMonth);
    const done = stored && monthIndex(stored.slice(0, 7)) < target ? monthIndex(stored.slice(0, 7)) : null;
    let from: number | null = done;
    let firstMissing = target;
    let offer = false;
    if (done != null) {
      firstMissing = done + 1;
    } else {
      // The first run after the update: a month that already has budgets was set up by hand, so the ones left out
      // may have been left out on purpose. They stay on the "Continue" card, for this month only.
      const last = await tx.getFirstAsync<{ month: string | null }>(
        'SELECT MAX(period_month) AS month FROM budgets WHERE period_month <= ?',
        [periodMonth]
      );
      // No budgets yet: nothing to carry and nothing to remember.
      if (!last?.month) return;
      from = monthIndex(last.month);
      // So was one that is empty because its budgets were deleted: those must not come back by themselves.
      if (from === target || (await hadDeletedBudget(tx, periodMonth, nudges))) {
        offer = true;
        from = null;
      }
    }
    if (from != null && target - from <= MAX_MONTHS_BACK) {
      const rows = await tx.getAllAsync<{ category_id: string; limit_minor: number; rollover: number }>(
        // Covering another budget was for that month only.
        `SELECT b.category_id, b.limit_amount_minor - COALESCE(b.moved_minor, 0) AS limit_minor, b.rollover
         FROM budgets b JOIN categories c ON c.id = b.category_id
         WHERE b.period_month = ? AND c.archived = 0 AND c.kind = 'expense'
           AND b.limit_amount_minor - COALESCE(b.moved_minor, 0) > 0`,
        [monthAt(from)]
      );
      for (let month = firstMissing; month <= target; month++) {
        for (const row of rows) {
          const there = await tx.getFirstAsync(
            'SELECT id FROM budgets WHERE category_id = ? AND period_month = ?',
            [row.category_id, monthAt(month)]
          );
          if (there) continue;
          await tx.runAsync(
            'INSERT INTO budgets (id, category_id, period_month, limit_amount_minor, rollover) VALUES (?, ?, ?, ?, ?)',
            [newId(), row.category_id, monthAt(month), row.limit_minor, row.rollover ? 1 : 0]
          );
          added++;
        }
      }
    }
    await tx.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [BUDGETS_CARRIED_KEY, offer ? `${periodMonth}:offer` : periodMonth]
    );
  });
  return added;
}
