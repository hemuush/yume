import { runDueRecurringRules } from '@/db/recurring';
import { emitTransactionsChanged } from './dataEvents';

/**
 * Records the scheduled entries that have come due, and tells an open screen when any were. Used where the app is not
 * coming to the front (a widget being drawn, a restore just finished); there runAppMaintenance does it. Safe to run
 * twice at once, even from two processes: runDueRecurringRules checks and moves each rule on in one write transaction.
 */
export async function catchUpScheduledEntries(): Promise<number> {
  const posted = await runDueRecurringRules();
  if (posted > 0) emitTransactionsChanged();
  return posted;
}
