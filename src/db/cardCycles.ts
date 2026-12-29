import { listAccounts, getAccountFlow } from './accounts';
import { getCorrectedMinor } from './balanceCorrections';
import { buildCardCycle, cycleDates, CardCycle } from '@/lib/cardCycle';
import { toLocalIsoDate } from '@/lib/date';
import type { Account } from '@/types';
import { cachedRead } from './readCache';

/**
 * Cycle for each card with a statement day and bill due day, derived from its entries: owed at statement-day
 * end, paid into it since, and spent on it since.
 */

export interface AccountCardCycle extends CardCycle {
  accountId: string;
  accountName: string;
  /** The card's own currency: every amount in the cycle is in it. */
  currency: string;
}

/** Whether an account has what a bill cycle needs. */
function tracksCardCycle(a: Account): a is Account & { statementDay: number; dueDay: number } {
  return a.type === 'credit_card' && a.statementDay != null && a.dueDay != null;
}

/** One card's cycle as of `today`. */
export async function getCardCycle(
  account: Account,
  today: string = toLocalIsoDate(new Date())
): Promise<AccountCardCycle | null> {
  if (!tracksCardCycle(account)) return null;
  const { statementDate, cycleStart } = cycleDates(account.statementDay, account.dueDay, today);
  const [upToStatement, since, corrected] = await Promise.all([
    getAccountFlow(account.id, { end: statementDate }),
    getAccountFlow(account.id, { start: cycleStart, end: today }),
    getCorrectedMinor(account.id, statementDate, today),
  ]);
  // A card's balance is what's in it: negative while money is owed.
  const balanceAtStatement =
    account.openingBalanceMinor + upToStatement.inMinor - upToStatement.outMinor + corrected.before;
  const cycle = buildCardCycle({
    statementDay: account.statementDay,
    dueDay: account.dueDay,
    today,
    owedAtStatementMinor: -balanceAtStatement,
    // Owing less than the entries say means a payment that was never recorded. Owing more is no one's spending, so
    // it shows in the balance, not in this cycle.
    paidSinceMinor: since.inMinor + Math.max(0, corrected.since),
    spentThisCycleMinor: since.expenseMinor,
    minDueBp: account.minDueBp,
    minDueFloorMinor: account.minDueFloorMinor,
  });
  return { ...cycle, accountId: account.id, accountName: account.name, currency: account.currency };
}

/** Every tracked card's cycle, for Plan's Coming up and Home's Needs you. */
export function listCardCycles(today: string = toLocalIsoDate(new Date())): Promise<AccountCardCycle[]> {
  // Home, its Needs you list and Plan all ask for today's; computed once per change.
  return cachedRead(`cardCycles:${today}`, async () => {
    const cards = (await listAccounts()).filter(tracksCardCycle);
    const cycles = await Promise.all(cards.map((c) => getCardCycle(c, today)));
    return cycles.filter((c): c is AccountCardCycle => c != null);
  });
}
