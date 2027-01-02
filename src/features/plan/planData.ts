import { accountShortfalls, type AccountShortfall } from './accountShortfalls';
import type { LaterEntry } from '@/db/laterEntries';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { categorySentence, parentNameOf } from '@/lib/categoryLabel';
import { investRole, investRuleTitle, investmentIdsOf } from '@/lib/investment';
import { isSavingsEntry } from '@/lib/privateSummary';
import { recurringRulesInCurrency } from '@/lib/recurringScope';
import { savingsAccountIdsOf } from '@/lib/account';
import type { listCardCycles } from '@/db/cardCycles';
import type { getLoanProgress, listPendingLoanPayments } from '@/db/loans';
import type { Account, Category, Loan, RecurringRule } from '@/types';
import { buildDueItems, buildLoansSummary, PLAN_DAYS } from './planOverview';
import { buildRunway, isMoneyIn, movesMoney, transferFlow, type Runway } from './runway';
import type { PaidScheduled } from '@/db/paidScheduled';

/** Everything the Plan page shows, worked out from what was read (see `buildPlanData`). */
export interface PlanData {
  hideAmounts: boolean;
  currency: string;
  accounts: Account[];
  categories: Category[];
  loanDetails: Loan[];
  ruleDetails: RecurringRule[];
  schedule: Runway;
  shortfalls: AccountShortfall[];
  /** Payment-sheet balances, by account id. */
  balances: Record<string, number>;
  today: string;
  /** Still to leave from today to the end of this month, what is overdue included. */
  leftThisMonthMinor: number;
  /** What schedules and EMIs have moved so far this month; null when it could not be read or amounts are hidden. */
  paidThisMonth: { date: string; flow: 'out' | 'in'; amountMinor: number }[] | null;
}

/** What the Plan page reads. */
export interface PlanInput {
  hideAmounts: boolean;
  rules: RecurringRule[];
  loans: Loan[];
  progress: Awaited<ReturnType<typeof getLoanProgress>>;
  categories: Category[];
  accounts: Account[];
  cardCycles: Awaited<ReturnType<typeof listCardCycles>>;
  currency: string;
  loanPayments: Awaited<ReturnType<typeof listPendingLoanPayments>>;
  /** Entries recorded for a later day, which the balances don't hold yet. */
  later?: LaterEntry[];
  /** This month's recorded scheduled payments. */
  paid?: PaidScheduled[] | null;
  /** Today's date (ISO). */
  today: string;
}

export function buildPlanData(input: PlanInput): PlanData {
  const { hideAmounts, rules, loans, progress, categories, accounts, currency, loanPayments, today } = input;
  const until = addDaysToIsoDate(today, PLAN_DAYS - 1);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  // Totals and the runway are in the default currency; another currency's card bill isn't added to them.
  const cardCycles = input.cardCycles.filter((c) => accountsById.get(c.accountId)?.currency === currency);
  const categoryLabelOf = (id: string | null) => {
    const cat = id ? categoriesById.get(id) : undefined;
    return cat ? categorySentence(cat.name, parentNameOf(id, categoriesById)) : undefined;
  };
  const savingsIds = savingsAccountIdsOf(accounts);
  const accountName = (id: string | null) => (id ? accountsById.get(id)?.name : undefined) ?? '—';
  const loansSummary = buildLoansSummary(loans, progress);
  // Same label Home's Upcoming list uses for a rule.
  const investIds = investmentIdsOf(accounts);
  const ruleLabel = (r: RecurringRule) => {
    const role = investRole(r, investIds);
    if (role) return investRuleTitle(role, accountName(r.accountId), accountName(r.toAccountId));
    return r.type === 'transfer'
      ? `${accountName(r.accountId)} → ${accountName(r.toAccountId)}`
      : r.note || categoryLabelOf(r.categoryId) || 'Scheduled';
  };
  // The category under a row's title; left out where the title is the category.
  const categoryBeside = (r: RecurringRule) => {
    const category = r.type === 'transfer' ? undefined : categoryLabelOf(r.categoryId);
    return category && category !== ruleLabel(r) ? { category } : {};
  };
  // A transfer is listed only when it moves money you can spend.
  const transferOf = (r: RecurringRule) => {
    const flow = transferFlow(r, accountsById, currency);
    if (!flow) return undefined;
    const role = investRole(r, investIds);
    const sub =
      role === 'invest'
        ? `From ${accountName(r.accountId)}`
        : role === 'withdraw'
          ? `To ${accountName(r.toAccountId)}`
          : flow === 'out'
            ? `Moving to ${accountName(r.toAccountId)}`
            : `Coming back from ${accountName(r.accountId)}`;
    return { flow, sub, invest: role === 'invest' || role === 'withdraw' };
  };
  const toRuleInput = (r: RecurringRule) => ({
    ...categoryBeside(r),
    id: r.id,
    type: r.type,
    active: r.active,
    nextRunDate: r.nextRunDate,
    frequency: r.frequency,
    intervalCount: r.intervalCount,
    anchorDay: r.anchorDay,
    nextAmountMinor: r.nextAmountMinor,
    scheduledDate: r.scheduledDate,
    endDate: r.endDate,
    amountMinor: r.amountMinor,
    label: ruleLabel(r),
    ...(r.postingMode === 'confirm' || r.held ? { confirm: true } : {}),
    ...(r.handEntered ? { handEntered: true } : {}),
    ...(r.type === 'transfer' ? { transfer: transferOf(r) } : {}),
  });
  // Any of these can be opened (an alert leads to one in another currency too); only the default currency's are added up.
  const ruleDetails = rules.filter((r) => !hideAmounts || !isSavingsEntry(r, categoriesById, savingsIds));
  const visibleRules = recurringRulesInCurrency(ruleDetails, accounts, currency);
  // Every run in the 30 days Plan shows: a weekly bill is due twice in it, not once.
  const dueUpTo = (end: string) =>
    buildDueItems(loansSummary.rows, visibleRules.map(toRuleInput), cardCycles, end, loanPayments);
  const dueItems = dueUpTo(until);
  // A 31-day month seen on its 1st ends a day past the 30 listed.
  const monthEnd = monthEndOf(today);
  const leftThisMonthMinor = (monthEnd > until ? dueUpTo(monthEnd) : dueItems)
    .filter((item) => item.dueDate <= monthEnd && !item.typed && movesMoney(item) && !isMoneyIn(item))
    .reduce((sum, item) => sum + item.amountMinor, 0);
  const paidThisMonth =
    hideAmounts || !input.paid
      ? null
      : input.paid.flatMap((entry) => {
          // A card payment is a transfer that counts: it is listed as the card's bill until it is paid.
          const flow =
            entry.type === 'expense'
              ? ('out' as const)
              : entry.type === 'income'
                ? ('in' as const)
                : accountsById.get(entry.toAccountId ?? '')?.type === 'credit_card'
                  ? ('out' as const)
                  : transferFlow(entry, accountsById, currency);
          return flow ? [{ date: entry.date, flow, amountMinor: entry.amountMinor }] : [];
        });
  return {
    hideAmounts,
    currency,
    accounts,
    categories,
    loanDetails: loans,
    ruleDetails,
    shortfalls: hideAmounts ? [] : accountShortfalls(input, loanPayments, today, dueItems),
    schedule: buildRunway(dueItems, today, PLAN_DAYS),
    // A savings balance stays hidden in privacy mode, so the pay sheet doesn't show it either.
    balances: Object.fromEntries(
      accounts.filter((a) => !(hideAmounts && a.type === 'savings')).map((a) => [a.id, a.currentBalanceMinor])
    ),
    today,
    leftThisMonthMinor,
    paidThisMonth,
  };
}

/** Today's date, and the last day of the 30 days Plan shows. */
export function planWindow(now = new Date()) {
  const today = toLocalIsoDate(now);
  return { today, until: addDaysToIsoDate(today, PLAN_DAYS - 1) };
}

function monthEndOf(today: string): string {
  const [year, month] = today.split('-').map(Number);
  return toLocalIsoDate(new Date(year, month, 0));
}
