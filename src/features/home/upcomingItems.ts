import type Feather from '@expo/vector-icons/Feather';
import { investRole, investRuleTitle } from '@/lib/investment';
import { theme } from '@/constants/theme';
import { hexToRgba, shade } from '@/lib/color';
import { DUE_SOON_DAYS, dueDateLabel, isDueUrgent } from '@/lib/dueDate';
import { daysUntilIsoDate } from '@/lib/date';
import { payCardRoute, PayCardRoute } from '@/lib/payCard';
import type { PlanCardBillInput } from '@/features/plan/planOverview';
import type { RecurringRule } from '@/types';

export interface UpcomingItem {
  key: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  iconBg: string;
  iconColor?: string;
  title: string;
  subtitle: string;
  amountMinor: number;
  /** Set on a card bill, which is in the card's own currency; everything else is in the default one. */
  currency?: string;
  sign: '+' | '-' | '';
  sortDate: string;
  route: '/loans' | `/loans?pay=${string}` | '/recurring' | PayCardRoute;
  ruleId?: string;
  urgent: boolean;
  /** An EMI or card bill to pay: its row ends in a "Pay" pill when pinned. */
  payable: boolean;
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
 * Same sources as Plan's Coming up so they can't disagree; the EMI icon is a wash of the accent.
 */
export function buildUpcomingItems(input: {
  loans: UpcomingLoanInput[];
  cardBills: PlanCardBillInput[];
  rules: RecurringRule[];
  accent: string;
  /** The picked theme's secondary: a transfer or uncoloured rule's tile takes a pale wash of it. */
  secondary?: string;
  accountName: (id: string | null | undefined) => string | undefined;
  categoryName: (id: string | null) => string | undefined;
  /** A bill's date tile takes a wash of its category's own colour. */
  categoryColor?: (id: string | null) => string | undefined;
  /** Accounts that are investments: a recurring transfer into one is listed as a SIP. */
  investmentIds?: ReadonlySet<string>;
}): Upcoming {
  const all: UpcomingItem[] = [];
  for (const loan of input.loans) {
    all.push({
      key: `loan-${loan.id}`,
      icon: 'calendar',
      iconBg: hexToRgba(input.accent, 0.18),
      iconColor: input.accent,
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
  for (const bill of input.cardBills) {
    if (bill.leftToPayMinor <= 0) continue;
    all.push({
      key: `card-${bill.accountId}`,
      icon: 'credit-card',
      iconBg: theme.colors.idGold,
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
    const role = input.investmentIds ? investRole(rule, input.investmentIds) : null;
    all.push({
      key: rule.id,
      icon:
        role === 'invest'
          ? 'trending-up'
          : isTransfer
            ? 'repeat'
            : rule.type === 'income'
              ? 'arrow-down-right'
              : 'arrow-up-right',
      iconBg: (() => {
        const c = isTransfer ? undefined : input.categoryColor?.(rule.categoryId);
        return c
          ? hexToRgba(c, 0.28)
          : input.secondary
            ? shade(input.secondary, 94)
            : theme.colors.secondaryTint;
      })(),
      title: role
        ? investRuleTitle(
            role,
            input.accountName(rule.accountId) ?? '—',
            input.accountName(rule.toAccountId) ?? '—'
          )
        : isTransfer
          ? `${input.accountName(rule.accountId) ?? '—'} → ${input.accountName(rule.toAccountId) ?? '—'}`
          : rule.note || input.categoryName(rule.categoryId) || 'Recurring',
      subtitle: dueDateLabel(rule.nextRunDate),
      amountMinor: rule.nextAmountMinor ?? rule.amountMinor,
      sign: rule.type === 'income' ? '+' : rule.type === 'expense' ? '-' : '',
      sortDate: rule.nextRunDate,
      route: '/recurring',
      ruleId: rule.id,
      urgent: isDueUrgent(rule.nextRunDate),
      payable: false,
      pinned: daysUntilIsoDate(rule.nextRunDate) < 0,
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
