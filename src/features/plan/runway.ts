import { addDaysToIsoDate } from '@/lib/date';
import { Account } from '@/types';
import type { PlanDueItem } from './planOverview';

/**
 * The days Scheduled lists: what leaves and what arrives on each. Pure (today is an input). Transfers that change
 * nothing you can spend are left out.
 */

/** Where day-to-day bills come out of: bank, cash and wallets in the default currency, not archived. */
export function isRunwayAccount(a: Account, currency: string): boolean {
  return (
    !a.archived &&
    !a.investment &&
    a.currency === currency &&
    (a.type === 'bank' || a.type === 'cash' || a.type === 'wallet')
  );
}

/**
 * Which way a scheduled transfer moves the spending balance, so the runway and the Upcoming lists agree:
 * `out` when it leaves bank, cash and wallets (a SIP, a move to savings), `in` when it comes back into them (a
 * withdrawal, a sweep from savings), null when it changes nothing you can spend (between two spending
 * accounts, between two savings/investments) or pays a credit card whose own bill is already counted.
 */
export function transferFlow(
  rule: { accountId: string; toAccountId?: string | null },
  accounts: Map<string, Account>,
  currency: string
): 'out' | 'in' | null {
  const from = accounts.get(rule.accountId);
  const to = rule.toAccountId ? accounts.get(rule.toAccountId) : undefined;
  if (!from || !to || from.type === 'credit_card') return null;
  // Paying a card whose bill is tracked is already counted as that bill; paying one that is not tracked is
  // plain money out, or an automatic payment would vanish from the runway.
  if (to.type === 'credit_card' && to.statementDay != null && to.dueDay != null) return null;
  const fromSpend = isRunwayAccount(from, currency);
  const toSpend = isRunwayAccount(to, currency);
  return fromSpend && !toSpend ? 'out' : !fromSpend && toSpend ? 'in' : null;
}

export interface RunwayDay {
  date: string;
  /** What moves money that day (EMIs, bills, income); anything overdue counts on the first day. */
  items: PlanDueItem[];
  outMinor: number;
  inMinor: number;
}

export interface Runway {
  days: RunwayDay[];
}

/** Whether an item changes what can be spent, so belongs on the runway. */
export const movesMoney = (it: PlanDueItem) =>
  it.kind === 'emi' || it.kind === 'bill' || it.kind === 'income' || it.transfer !== undefined;
/** Money coming in: income, or a transfer back into spending accounts. */
export const isMoneyIn = (it: Pick<PlanDueItem, 'kind' | 'transfer'>) =>
  it.kind === 'income' || it.transfer?.flow === 'in';

/** The next `count` days from `today`, each with what is due on it and what that adds up to each way. */
export function buildRunway(items: PlanDueItem[], today: string, count: number): Runway {
  const days = Array.from({ length: count }, (_, i): RunwayDay => {
    const date = addDaysToIsoDate(today, i);
    const dayItems = items.filter(
      (it) => movesMoney(it) && (i === 0 ? it.dueDate <= date : it.dueDate === date)
    );
    const total = (list: PlanDueItem[]) => list.reduce((sum, it) => sum + (it.typed ? 0 : it.amountMinor), 0);
    return {
      date,
      items: dayItems,
      outMinor: total(dayItems.filter((it) => !isMoneyIn(it))),
      inMinor: total(dayItems.filter(isMoneyIn)),
    };
  });
  return { days };
}
