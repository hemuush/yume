import { openCardBills, type CarriedBill } from '@/lib/cardCycle';
import { parseLocalIsoDate } from '@/lib/date';
import { advanceOccurrence } from '@/lib/recurrence';
import type { RecurrenceFrequency } from '@/types';
import { payCardRoute, PayCardRoute } from '@/lib/payCard';

/**
 * What Scheduled says about loans, bills and income, from data the screen already fetched. Pure (today's date is an
 * input), so rules are tested without a DB or clock.
 */

/** Where a scheduled row leads when it has no sheet of its own. */
export type PlanRoute = '/recurring' | '/loans' | PayCardRoute;

/* ---------- Loans ---------- */

export interface PlanLoanInput {
  id: string;
  counterparty: string;
  direction: 'borrowed' | 'lent';
  status: 'active' | 'closed' | 'defaulted';
}

export interface PlanLoanProgressInput {
  loanId: string;
  nextDueDate: string | null;
  nextEmiMinor: number | null;
}

interface PlanLoanRow {
  id: string;
  name: string;
  direction: 'borrowed' | 'lent';
  nextDueDate: string | null;
  nextEmiMinor: number | null;
}

/** Every open loan with its next installment: borrowed first, soonest first, then money lent. */
export function buildLoansSummary(
  loans: PlanLoanInput[],
  progress: PlanLoanProgressInput[]
): { rows: PlanLoanRow[] } {
  const byId = new Map(progress.map((p) => [p.loanId, p]));
  const rows = loans
    .filter((l) => l.status !== 'closed')
    .map((l): PlanLoanRow => {
      const p = byId.get(l.id);
      return {
        id: l.id,
        name: l.counterparty,
        direction: l.direction,
        nextDueDate: p?.nextDueDate ?? null,
        nextEmiMinor: p?.nextEmiMinor ?? null,
      };
    });
  rows.sort((a, b) => {
    if (a.direction !== b.direction) return a.direction === 'borrowed' ? -1 : 1;
    if (a.nextDueDate && b.nextDueDate)
      return a.nextDueDate < b.nextDueDate ? -1 : a.nextDueDate > b.nextDueDate ? 1 : 0;
    return a.nextDueDate ? -1 : b.nextDueDate ? 1 : 0;
  });
  return { rows };
}

/* ---------- Coming up ---------- */

export interface PlanRuleInput {
  nextAmountMinor?: number | null;
  scheduledDate?: string | null;
  id: string;
  type: 'income' | 'expense' | 'transfer';
  active: boolean;
  nextRunDate: string;
  amountMinor: number;
  /** Already resolved by the screen: the rule's note, its category, or "From → To" for a transfer. */
  label: string;
  /** Its category, when the label doesn't already say it. */
  category?: string;
  /** Its cadence, so a weekly or daily rule shows every run in the window, not only the next. */
  frequency?: RecurrenceFrequency;
  intervalCount?: number;
  /** Original month-day, retained when the next run was clamped by a shorter month. */
  anchorDay?: number | null;
  endDate?: string | null;
  /** A transfer that moves your spendable money (see transferFlow): which way, and how its row reads. */
  transfer?: DueTransfer;
  /** The rule waits to be recorded by hand ("Confirm first"). */
  confirm?: boolean;
  /** Its next run looks typed in by hand already. */
  handEntered?: boolean;
}

/** What a scheduled transfer does to the money you can spend, and how its row describes it. */
interface DueTransfer {
  flow: 'out' | 'in';
  /** The row's second line: "From HDFC", "Moving to Savings". */
  sub: string;
  invest: boolean;
}

type DueKind = 'emi' | 'bill' | 'income' | 'transfer';

export interface PlanDueItem {
  key: string;
  title: string;
  kind: DueKind;
  dueDate: string;
  amountMinor: number;
  route: PlanRoute;
  /** Set on an EMI — Scheduled's Pay pill records that loan's next installment. */
  loanId?: string;
  nextInstallment?: boolean;
  ruleId?: string;
  /** The next run of a "Confirm first" rule, which Scheduled can record from its row. */
  confirm?: boolean;
  /** Set on a transfer that leaves or re-enters your spending accounts. */
  transfer?: DueTransfer;
  /** A scheduled entry's category, when its title doesn't already say it: Scheduled writes it under the title. */
  category?: string;
  /** A run already typed in by hand: still listed, to record or skip, and left out of what is due. */
  typed?: boolean;
}

/** A credit card's bill still to pay (from listCardCycles). */
export interface PlanCardBillInput {
  accountId: string;
  accountName: string;
  /** The card's own currency; without it, the default one. */
  currency?: string;
  dueDate: string;
  leftToPayMinor: number;
  /** The part of it that is an earlier bill, listed on its own due date. */
  carried?: CarriedBill | null;
}

/**
 * Every dated thing coming up, soonest first: next EMI per borrowed loan, next run per active recurring
 * rule, and card bills with something left. Money you lent isn't here: its installments come back to you.
 */
export function buildDueItems(
  loanRows: PlanLoanRow[],
  rules: PlanRuleInput[],
  cardBills: PlanCardBillInput[] = [],
  /** The last day the screen shows (YYYY-MM-DD): a rule's runs up to it are listed, each on its own day. */
  untilDate?: string,
  loanPayments?: { id: string; loanId: string; dueDate: string; emiAmountMinor: number }[]
): PlanDueItem[] {
  const items: PlanDueItem[] = [];
  for (const l of loanRows) {
    if (l.direction !== 'borrowed' || !l.nextDueDate || l.nextEmiMinor == null) continue;
    const payments = loanPayments?.filter((p) => p.loanId === l.id) ?? [
      { id: l.id, dueDate: l.nextDueDate, emiAmountMinor: l.nextEmiMinor },
    ];
    for (const [index, payment] of payments.entries()) {
      if (untilDate && payment.dueDate > untilDate) continue;
      items.push({
        key: index === 0 ? `loan-${l.id}` : `loan-${l.id}-${payment.id}`,
        nextInstallment: index === 0,
        title: l.name,
        kind: 'emi',
        dueDate: payment.dueDate,
        amountMinor: payment.emiAmountMinor,
        route: '/loans',
        loanId: l.id,
      });
    }
  }
  for (const r of rules) {
    if (!r.active) continue;
    // The next run always; then, with a cadence and a window, each later run up to the window's end.
    let date = r.nextRunDate;
    for (let n = 0; n < 100; n++) {
      items.push({
        key: n === 0 ? `rule-${r.id}` : `rule-${r.id}-${date}`,
        title: r.label,
        kind: r.type === 'expense' ? 'bill' : r.type,
        dueDate: date,
        amountMinor: n === 0 ? (r.nextAmountMinor ?? r.amountMinor) : r.amountMinor,
        route: '/recurring',
        ruleId: r.id,
        ...(n === 0 && r.confirm ? { confirm: true } : {}),
        ...(n === 0 && r.handEntered ? { typed: true } : {}),
        ...(r.transfer ? { transfer: r.transfer } : {}),
        ...(r.category ? { category: r.category } : {}),
      });
      if (!r.frequency || !untilDate) break;
      date = advanceOccurrence({ ...r, frequency: r.frequency, intervalCount: r.intervalCount ?? 1 }, date);
      if (date > untilDate || (r.endDate && date > r.endDate)) break;
    }
  }
  for (const c of openCardBills(cardBills)) {
    items.push({
      key: c.billKey,
      title: `${c.accountName} bill`,
      kind: 'bill',
      dueDate: c.dueDate,
      amountMinor: c.leftToPayMinor,
      route: payCardRoute(c.accountId, c.leftToPayMinor),
    });
  }
  return items.sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
}

/** The window the Plan tab looks ahead, in days. */
export const PLAN_DAYS = 30;

/** A day with things due, for Coming up — its items and their total going out. */
export interface DueGroup {
  date: string;
  items: PlanDueItem[];
  outMinor: number;
}

/** An EMI or card bill this close is flagged amber in Coming up, as on Home. */
const PLAN_SOON_DAYS = 3;

/**
 * How urgent a Coming up row looks, by Home's rules: red when outgoing money is late or due today, amber
 * when an EMI or card bill is a few days away, else nothing so colour still means something.
 */
export function dueTone(item: PlanDueItem, today: string): 'urgent' | 'soon' | null {
  if (item.typed || (item.kind !== 'emi' && item.kind !== 'bill')) return null;
  const days = Math.round(
    (parseLocalIsoDate(item.dueDate).getTime() - parseLocalIsoDate(today).getTime()) / 86400000
  );
  if (days <= 0) return 'urgent';
  const pinned = item.kind === 'emi' || item.key.startsWith('card-');
  return pinned && days <= PLAN_SOON_DAYS ? 'soon' : null;
}
