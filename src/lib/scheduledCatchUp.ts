import { carryBudgetsForward } from '@/db/budgetCarry';
import { runDueRecurringRules } from '@/db/recurring';
import { emitTransactionsChanged } from './dataEvents';

/**
 * Records the scheduled entries that have come due, and tells an open screen when any were. Used where the app is not
 * coming to the front (a widget being drawn, a restore just finished); there runAppMaintenance does it. Safe to run
 * twice at once, even from two processes: runDueRecurringRules checks and moves each rule on in one write transaction.
 */
export async function catchUpScheduledEntries(): Promise<number> {
  // First, as runAppMaintenance does, so an entry posted on the 1st is checked against this month's budgets.
  const carried = await carryBudgetsForward().catch((e) => {
    console.warn('Budgets could not be carried over:', e);
    return 0;
  });
  const posted = await runDueRecurringRules().catch((e) => {
    if (carried > 0) emitTransactionsChanged();
    throw e;
  });
  if (posted + carried > 0) emitTransactionsChanged();
  return posted;
}
