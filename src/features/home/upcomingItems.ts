import { investRole, investRuleTitle } from '@/lib/investment';
import { DUE_SOON_DAYS, dueDateLabel, isDueUrgent } from '@/lib/dueDate';
import { daysUntilIsoDate } from '@/lib/date';
import { openCardBills } from '@/lib/cardCycle';
import { payCardRoute, PayCardRoute } from '@/lib/payCard';
import type { PlanCardBillInput } from '@/features/plan/planOverview';
import type { RecurringRule } from '@/types';

export interface UpcomingItem {
  key: string;
  title: string;
  subtitle: string;
  amountMinor: number;
  /** Set on a card bill, which is in the card's own currency; everything else is in the default one. */
  currency?: string;
  sign: '+' | '-' | '';
  sortDate: string;
  route: '/loans' | `/loans?pay=${string}` | '/recurring' | PayCardRoute;
  ruleId?: string;
  /** Its line icon on Home: a rule's own category, a bank for an EMI, a card for a card bill. */
  icon?: { name: string; color?: string };
  urgent: boolean;
  /** An EMI or card bill to pay: its row ends in a "Pay" pill when pinned. */
  payable: boolean;
  /** A "Confirm first" entry: from its due day it waits to be recorded. */
  toRecord?: boolean;
  /** Late, or an EMI or card bill due within DUE_SOON_DAYS: listed first, under "Due soon". */
  pinned: boolean;
}

/** How far ahead Home's Upcoming looks. Overdue items are always included on top of this. */
export const UPCOMING_DAYS = 7;
export { DUE_SOON_DAYS } from '@/lib/dueDate';

interface UpcomingLoanInput {
  id: string;
  name: string;
  nextDueDate: string;
  nextEmiMinor: number;
}

export interface Upcoming {
  /** Next occurrence from every supported schedule, before the short-window filter. */
  all?: UpcomingItem[];
  /** Bills to pay soon (or late) first, then everything else due within UPCOMING_DAYS, each soonest first. */
  items: UpcomingItem[];
  /** The first thing due after the window, for a week with nothing in it. */
  next: UpcomingItem | null;
}

/**
 * Home's Upcoming: next 7 days of EMIs, recurring rules and unpaid card bills, overdue first.
 * Same sources as Plan's Coming up so they can't disagree.
 */
export function buildUpcomingItems(input: {
  loans: UpcomingLoanInput[];
  cardBills: PlanCardBillInput[];
  rules: RecurringRule[];
  accountName: (id: string | null | undefined) => string | undefined;
  categoryName: (id: string | null) => string | undefined;
  /** A category's icon and colour, for a rule's row. */
  categoryIcon?: (id: string | null) => { name: string; color?: string } | undefined;
  /** Accounts that are investments: a recurring transfer into one is listed as a SIP. */
  investmentIds?: ReadonlySet<string>;
}): Upcoming {
  const all: UpcomingItem[] = [];
  for (const loan of input.loans) {
    all.push({
      key: `loan-${loan.id}`,
      title: `${loan.name} EMI`,
      subtitle: dueDateLabel(loan.nextDueDate),
      amountMinor: loan.nextEmiMinor,
      sign: '-',
      sortDate: loan.nextDueDate,
      // Straight to this loan's pay sheet: "Pay" shouldn't land on the list.
      route: `/loans?pay=${loan.id}`,
      urgent: isDueUrgent(loan.nextDueDate),
      payable: true,
      pinned: daysUntilIsoDate(loan.nextDueDate) <= DUE_SOON_DAYS,
    });
  }
  for (const bill of openCardBills(input.cardBills)) {
    all.push({
      key: bill.billKey,
      title: `${bill.accountName} bill`,
      subtitle: dueDateLabel(bill.dueDate),
      amountMinor: bill.leftToPayMinor,
      currency: bill.currency,
      sign: '-',
      sortDate: bill.dueDate,
      route: payCardRoute(bill.accountId, bill.leftToPayMinor),
      urgent: isDueUrgent(bill.dueDate),
      payable: true,
      pinned: daysUntilIsoDate(bill.dueDate) <= DUE_SOON_DAYS,
    });
  }
  for (const rule of input.rules) {
    if (!rule.active) continue;
    const isTransfer = rule.type === 'transfer';
    const icon = isTransfer ? { name: 'swap-horizontal' } : input.categoryIcon?.(rule.categoryId);
    const role = input.investmentIds ? investRole(rule, input.investmentIds) : null;
    all.push({
      key: rule.id,
      title: role
        ? investRuleTitle(
            role,
            input.accountName(rule.accountId) ?? '—',
            input.accountName(rule.toAccountId) ?? '—'
          )
        : isTransfer
          ? `${input.accountName(rule.accountId) ?? '—'} → ${input.accountName(rule.toAccountId) ?? '—'}`
          : rule.note || input.categoryName(rule.categoryId) || 'Scheduled',
      subtitle: dueDateLabel(rule.nextRunDate),
      amountMinor: rule.nextAmountMinor ?? rule.amountMinor,
      sign: rule.type === 'income' ? '+' : rule.type === 'expense' ? '-' : '',
      sortDate: rule.nextRunDate,
      route: '/recurring',
      ruleId: rule.id,
      ...(icon && input.categoryIcon ? { icon } : {}),
      urgent: isDueUrgent(rule.nextRunDate),
      payable: false,
      pinned: daysUntilIsoDate(rule.nextRunDate) < 0,
      ...(rule.postingMode === 'confirm' ||
      rule.held ||
      (rule.handEntered && daysUntilIsoDate(rule.nextRunDate) <= 0)
        ? { toRecord: true }
        : {}),
    });
  }
  all.sort((a, b) =>
    a.sortDate !== b.sortDate ? (a.sortDate < b.sortDate ? -1 : 1) : b.amountMinor - a.amountMinor
  );
  const inWindow = all.filter((i) => daysUntilIsoDate(i.sortDate) <= UPCOMING_DAYS);
  // Bills to pay come first, each group still soonest first.
  const items = [...inWindow.filter((i) => i.pinned), ...inWindow.filter((i) => !i.pinned)];
  return { all, items, next: all.find((i) => daysUntilIsoDate(i.sortDate) > UPCOMING_DAYS) ?? null };
}

/** The days of `month` (YYYY-MM) with money to pay, for the ring's dots. Income and transfers get none. */
export function billDaysIn(upcoming: Upcoming, month: string): number[] {
  const days = new Set<number>();
  for (const item of upcoming.all ?? upcoming.items) {
    if (item.sign === '-' && item.sortDate.startsWith(month)) days.add(Number(item.sortDate.slice(8, 10)));
  }
  return [...days];
}
