import { getAccountFlow } from './accountFlow';
import { getCorrectedMinor } from './balanceCorrections';
import {
  buildCardCycle,
  cycleDates,
  dueDateFor,
  lastStatementDate,
  minimumDue,
  type CardCycle,
  type CarriedBill,
} from '@/lib/cardCycle';
import { addDaysToIsoDate, createdLocalDate, toLocalIsoDate } from '@/lib/date';
import type { Account } from '@/types';

/** One card's bill from its entries. Apart from cardCycles.ts, which reads accounts: the reminder scheduler needs this too. */

export interface AccountCardCycle extends CardCycle {
  accountId: string;
  accountName: string;
  /** The card's own currency: every amount in the cycle is in it. */
  currency: string;
  /** An earlier bill never paid, once the next statement has come; null or missing when there is none. */
  carried?: CarriedBill | null;
}

/** What a bill is worked out from. */
export type BillCard = Pick<
  Account,
  | 'id'
  | 'name'
  | 'type'
  | 'currency'
  | 'openingBalanceMinor'
  | 'statementDay'
  | 'dueDay'
  | 'minDueBp'
  | 'minDueFloorMinor'
  | 'createdAt'
>;
type TrackedCard<T extends BillCard> = T & { statementDay: number; dueDay: number };

/** Whether an account has what a bill cycle needs. */
export function tracksCardCycle<T extends BillCard>(a: T): a is TrackedCard<T> {
  return a.type === 'credit_card' && a.statementDay != null && a.dueDay != null;
}

/** What a statement said was owed, and what has been paid into the card since. */
async function statementOf(card: BillCard, statementDate: string, today: string) {
  const [upTo, since, corrected] = await Promise.all([
    getAccountFlow(card.id, { end: statementDate }),
    getAccountFlow(card.id, { start: addDaysToIsoDate(statementDate, 1), end: today }),
    getCorrectedMinor(card.id, statementDate, today),
  ]);
  // A card's balance is what's in it: negative while money is owed.
  const owedMinor = upTo.outMinor - upTo.inMinor - card.openingBalanceMinor - corrected.before;
  // Owing less than the entries say means a payment that was never recorded. Owing more is no one's spending, so it
  // shows in the balance, not in this cycle.
  return { owedMinor, since: { ...since, inMinor: since.inMinor + Math.max(0, corrected.since) } };
}

/** How many statements back an unpaid bill is followed. */
const CARRIED_STATEMENTS = 12;

/**
 * The bill, or bills, from before the last statement that are still unpaid. Worked out, never stored. Only money that
 * came into the card after a statement pays it, oldest first, and it counts as paid when that covers the statement in
 * full. A card with a minimum due set whose minimum was paid isn't late: the bank moves the rest to the new bill, and so
 * does this. Nothing is claimed about bills due before the card was added.
 */
async function carriedBill(
  card: TrackedCard<BillCard>,
  lastStatement: string,
  leftToPayMinor: number,
  today: string
): Promise<CarriedBill | null> {
  const added = createdLocalDate(card.createdAt);
  // The newest unpaid statement holds every older one, so its figure is the total; the date goes back to the oldest.
  let totalMinor = 0;
  let oldestDue: string | null = null;
  let statementDate = lastStatement;
  for (let i = 0; i < CARRIED_STATEMENTS; i++) {
    statementDate = lastStatementDate(card.statementDay, addDaysToIsoDate(statementDate, -1));
    const dueDate = dueDateFor(card.dueDay, statementDate);
    if (dueDate < added) break;
    const { owedMinor, since } = await statementOf(card, statementDate, today);
    const left = Math.min(owedMinor - since.inMinor, leftToPayMinor);
    const minimum = minimumDue(owedMinor, card.minDueBp, card.minDueFloorMinor) ?? 0;
    if (left <= 0 || (minimum > 0 && since.inMinor >= minimum)) break;
    if (oldestDue === null) totalMinor = left;
    oldestDue = dueDate;
  }
  return oldestDue === null ? null : { dueDate: oldestDue, leftToPayMinor: totalMinor };
}

/** One card's cycle as of `today`. */
export async function getCardCycle(
  account: BillCard,
  today: string = toLocalIsoDate(new Date())
): Promise<AccountCardCycle | null> {
  if (!tracksCardCycle(account)) return null;
  const { statementDate } = cycleDates(account.statementDay, account.dueDay, today);
  const { owedMinor, since } = await statementOf(account, statementDate, today);
  const cycle = buildCardCycle({
    statementDay: account.statementDay,
    dueDay: account.dueDay,
    today,
    owedAtStatementMinor: owedMinor,
    paidSinceMinor: since.inMinor,
    spentThisCycleMinor: since.expenseMinor,
    minDueBp: account.minDueBp,
    minDueFloorMinor: account.minDueFloorMinor,
  });
  return {
    ...cycle,
    accountId: account.id,
    accountName: account.name,
    currency: account.currency,
    carried:
      cycle.leftToPayMinor > 0
        ? await carriedBill(account, statementDate, cycle.leftToPayMinor, today)
        : null,
  };
}
