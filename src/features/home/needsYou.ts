import type { AccountShortfall } from '@/features/plan/accountShortfalls';
import { dayMonth } from '@/lib/dateLabels';
import { categorySentence } from '@/lib/categoryLabel';
import { toLocalIsoDate, wholeDaysBetween } from '@/lib/date';
import { emiName } from '@/lib/emiName';
import { budgetPace } from '@/lib/pace';
import { openCardBills, type CarriedBill } from '@/lib/cardCycle';
import { hasRecentOffPhoneCopy } from '@/lib/offPhoneCopy';
import { formatPctChange } from '@/lib/format';

/**
 * The one list of things needing action (bell/Alerts); general info belongs in Upcoming and the month hero.
 * Pure (date is an input). Keys carry the situation (near/over, soon/due) so a dismissed item can return.
 */
export type NeedsYouTone = 'urgent' | 'warn' | 'info';
type NeedsYouAction =
  'loans' | 'budgets' | 'backup' | 'reports' | 'tidy' | 'recurring' | 'payCard' | 'shortfall' | 'record';

export interface NeedsYouItem {
  key: string;
  tone: NeedsYouTone;
  title: string;
  detail: string;
  amountMinor?: number;
  currency?: string;
  action: NeedsYouAction;
  /** Only the "no backup yet" reminder can be snoozed; everything else can be dismissed. */
  snoozable?: boolean;
  /** A credit card bill: which card, and what's left to pay. */
  payCard?: { accountId: string; amountMinor: number };
  /** A "Confirm first" entry to record: its rule and the oldest run still waiting. */
  record?: { ruleId: string; date: string };
  /** An EMI: the loan it is on. */
  loanId?: string;
  /** A budget to look at: which one. */
  budgetId?: string;
  /** The button's words, where the action's usual one would mislead. */
  verb?: string;
}

interface UnpaidEmi {
  loanId: string;
  counterparty: string;
  dueDate: string;
  emiAmountMinor: number;
}

export interface NeedsYouInput {
  shortfalls?: AccountShortfall[];
  /** Unpaid EMIs of borrowed loans, late ones and those up to EMI_DAYS_AHEAD away (listUnpaidEmis), soonest first. */
  emis?: UnpaidEmi[];
  /** This month's budgets (listBudgetsForMonth), any order. */
  budgets: {
    budget: { id: string };
    categoryName: string;
    parentName?: string | null;
    percentUsed: number;
    overBudget: boolean;
  }[];
  backup: {
    folderUri: string | null;
    lastResult: { ok: boolean; at?: string } | null;
    snoozedUntil: string | null;
    /** When a copy was last kept outside this phone. */
    offPhoneCopyAt?: string | null;
  };
  /** How many transactions exist at all — the "no backup yet" reminder waits until there's data worth losing. */
  transactionCount: number;
  /** The category well up on last month this month, if any (findTopGrowingCategory). */
  growing?: { categoryId: string; name: string; pctChange: number } | null;
  /** How many things Tidy up has found (tidyUpCount). */
  tidyCount?: number;
  /** Charges seen once a month for a while with no rule yet (findMonthlyPatterns), minus hidden ones. */
  monthlyPatterns?: {
    key: string;
    categoryName: string;
    parentName?: string | null;
    amountMinor: number;
    currency?: string;
  }[];
  /** Credit card bills (listCardCycles); only ones with something left to pay matter. */
  cardBills?: {
    accountId: string;
    accountName: string;
    currency?: string;
    dueDate: string;
    leftToPayMinor: number;
    carried?: CarriedBill | null;
  }[];
  /** "Confirm first" entries that have come due and are not recorded or skipped yet. */
  toRecord?: {
    ruleId: string;
    title: string;
    /** Every waiting run together. */
    amountMinor: number;
    currency?: string;
    count: number;
    handEntered?: boolean;
    firstDate: string;
    latestDate: string;
  }[];
  /** YYYY-MM-DD, local. */
  today: string;
  now: Date;
}

/** A budget at or past this share of its limit is worth a look. */
const BUDGET_ALERT_PCT = 90;
/** Don't nag about backups before the user has put real effort in. */
export const BACKUP_NUDGE_MIN_TRANSACTIONS = 10;
/** An EMI this close is a warning; up to EMI_DAYS_AHEAD away it's a heads-up. */
const EMI_SOON_DAYS = 3;
export const EMI_DAYS_AHEAD = 14;
/** A card bill shows in the last few days before it's due, and once it's late. */
const CARD_BILL_DAYS = 5;

/** Everything that needs you, most pressing first: urgent, then warnings, then info. */
export function buildNeedsYouItems(input: NeedsYouInput): NeedsYouItem[] {
  const items: NeedsYouItem[] = [];
  const warnedAccounts = new Set<string>();
  for (const gap of input.shortfalls ?? []) {
    const days = wholeDaysBetween(input.today, gap.date);
    if (days < 0 || days > 6 || warnedAccounts.has(gap.accountId)) continue;
    warnedAccounts.add(gap.accountId);
    items.push({
      key: `shortfall-${gap.accountId}-${gap.date}-${gap.amountMinor}`,
      action: 'shortfall',
      tone: days <= 1 ? 'urgent' : 'warn',
      title: gap.name,
      detail: days === 0 ? 'Projected shortfall today' : `Projected shortfall on ${dayMonth(gap.date)}`,
      amountMinor: gap.amountMinor,
      currency: gap.currency,
    });
  }

  // Each loan has its own rows, so putting one away never hides another's: what is due or late together, urgent, then
  // its next EMI, a warning in the last few days and a heads-up in the two weeks before.
  const byLoan = new Map<string, UnpaidEmi[]>();
  for (const emi of input.emis ?? []) byLoan.set(emi.loanId, [...(byLoan.get(emi.loanId) ?? []), emi]);
  for (const [loanId, emis] of byLoan) {
    const due = emis.filter((emi) => emi.dueDate <= input.today);
    const next = emis.find((emi) => emi.dueDate > input.today);
    const base = { title: emiName(emis[0].counterparty), action: 'loans' as const, loanId };
    const latest = due.at(-1);
    if (latest) {
      const late = wholeDaysBetween(latest.dueDate, input.today);
      items.push({
        ...base,
        // By the latest one, so a row put away is back when the next EMI is missed too.
        key: `emi-${loanId}-${latest.dueDate}-due`,
        tone: 'urgent',
        detail:
          due.length > 1
            ? `${due.length} EMIs unpaid since ${dayMonth(due[0].dueDate)}`
            : late === 0
              ? 'Due today'
              : `Overdue by ${late} day${late === 1 ? '' : 's'}`,
        amountMinor: due.reduce((sum, emi) => sum + emi.emiAmountMinor, 0),
        // The amount is every late EMI; the button records one.
        ...(due.length > 1 ? { verb: 'Pay oldest' } : {}),
      });
    }
    const days = next ? wholeDaysBetween(input.today, next.dueDate) : Infinity;
    if (next && days <= EMI_DAYS_AHEAD)
      items.push({
        ...base,
        key: `emi-${loanId}-${next.dueDate}-${days <= EMI_SOON_DAYS ? 'soon' : 'upcoming'}`,
        tone: days <= EMI_SOON_DAYS ? 'warn' : 'info',
        detail: days === 1 ? 'Due tomorrow' : `Due in ${days} days`,
        amountMinor: next.emiAmountMinor,
      });
  }

  // Card bills: a warning in the last few days, urgent once due or late.
  // The key carries the state, so a bill dismissed while "soon" returns on the day.
  for (const bill of openCardBills(input.cardBills ?? [])) {
    const days = wholeDaysBetween(input.today, bill.dueDate);
    if (days > CARD_BILL_DAYS) continue;
    const late = -days;
    items.push({
      key: `card-${bill.accountId}-${bill.dueDate}-${days <= 0 ? 'due' : 'soon'}`,
      tone: days <= 0 ? 'urgent' : 'warn',
      title: `${bill.accountName} bill`,
      detail:
        days > 1
          ? `Due in ${days} days`
          : days === 1
            ? 'Due tomorrow'
            : late === 0
              ? 'Due today'
              : `Overdue by ${late} day${late === 1 ? '' : 's'}`,
      amountMinor: bill.leftToPayMinor,
      ...(bill.currency ? { currency: bill.currency } : {}),
      action: 'payCard',
      payCard: { accountId: bill.accountId, amountMinor: bill.leftToPayMinor },
    });
  }

  // Pay, rent and other entries that wait for a tap. The key follows the latest run, so one dismissed (or missed) this
  // month is back when the next comes due.
  for (const entry of input.toRecord ?? []) {
    const late = wholeDaysBetween(entry.latestDate, input.today);
    items.push({
      key: `record-${entry.ruleId}-${entry.latestDate}`,
      tone: 'urgent',
      title: entry.title,
      detail: entry.handEntered
        ? 'You typed one already: record or skip'
        : entry.count > 1
          ? `${entry.count} to record since ${dayMonth(entry.firstDate)}`
          : late === 0
            ? 'Due today'
            : `Overdue by ${late} day${late === 1 ? '' : 's'}`,
      amountMinor: entry.amountMinor,
      ...(entry.currency ? { currency: entry.currency } : {}),
      action: 'record',
      record: { ruleId: entry.ruleId, date: entry.firstDate },
    });
  }

  // A backup that was set up and then failed: the user believes they're
  // protected and aren't.
  const { folderUri, lastResult, snoozedUntil, offPhoneCopyAt } = input.backup;
  if (folderUri && lastResult && !lastResult.ok) {
    items.push({
      // By day: put away, it comes back if the backup still fails on another one.
      key: lastResult.at ? `backup-failed-${toLocalIsoDate(new Date(lastResult.at))}` : 'backup-failed',
      tone: 'urgent',
      title: 'Last backup failed',
      detail: 'Check your backup folder',
      action: 'backup',
    });
  }

  // Budgets over, nearly out, or running ahead of the even-spending pace —
  // fullest first.
  const hot = input.budgets
    .map((b) => ({ b, pace: budgetPace(b.percentUsed / 100, input.today).state }))
    .filter(({ b, pace }) => b.overBudget || b.percentUsed >= BUDGET_ALERT_PCT || pace === 'ahead')
    .sort((x, y) => y.b.percentUsed - x.b.percentUsed);
  for (const { b, pace } of hot) {
    const state = b.overBudget ? 'over' : b.percentUsed >= BUDGET_ALERT_PCT ? 'near' : 'ahead';
    items.push({
      key: `budget-${b.budget.id}-${state}`,
      tone: 'warn',
      title: `${categorySentence(b.categoryName, b.parentName)} budget`,
      detail: b.overBudget
        ? 'Over budget'
        : `${Math.floor(b.percentUsed)}% used${pace === 'ahead' ? ' · ahead of pace' : ''}`,
      action: 'budgets',
      budgetId: b.budget.id,
    });
  }

  // Things Tidy up found in your data.
  if (input.tidyCount && input.tidyCount > 0) {
    items.push({
      key: `tidy-${input.tidyCount}`,
      tone: 'info',
      title: 'Tidy up',
      detail: `${input.tidyCount} thing${input.tidyCount === 1 ? '' : 's'} to check`,
      action: 'tidy',
    });
  }

  // A charge that keeps coming back monthly with no rule — once each; ✕
  // (or hiding it on Recurring) puts it away for good.
  for (const p of input.monthlyPatterns ?? []) {
    items.push({
      key: `looks-monthly-${p.key}`,
      tone: 'info',
      title: `${categorySentence(p.categoryName, p.parentName)} looks monthly`,
      detail: 'Set it up once in Scheduled',
      amountMinor: p.amountMinor,
      ...(p.currency ? { currency: p.currency } : {}),
      action: 'recurring',
    });
  }

  // A category well up on last month.
  if (input.growing) {
    items.push({
      key: `grow-${input.growing.categoryId}-${input.today.slice(0, 7)}`,
      tone: 'info',
      title: `${input.growing.name} is up ${formatPctChange(input.growing.pctChange)}`,
      detail: 'Against last month so far',
      action: 'reports',
    });
  }

  // No backup ever set up, once there's real data to lose. Snoozable.
  const snoozed = snoozedUntil != null && input.now.getTime() < new Date(snoozedUntil).getTime();
  if (
    !folderUri &&
    input.transactionCount >= BACKUP_NUDGE_MIN_TRANSACTIONS &&
    !snoozed &&
    !hasRecentOffPhoneCopy(offPhoneCopyAt, input.now)
  ) {
    items.push({
      key: 'backup-none',
      tone: 'info',
      title: offPhoneCopyAt ? 'Back up soon' : 'No backup yet',
      detail: offPhoneCopyAt
        ? `Your last copy is from ${dayMonth(toLocalIsoDate(new Date(offPhoneCopyAt)))}`
        : 'Your data only lives on this phone',
      action: 'backup',
      snoozable: true,
    });
  }

  // Urgent first, then warnings, then info — stable within each tone.
  const rank: Record<NeedsYouTone, number> = { urgent: 0, warn: 1, info: 2 };
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => rank[a.item.tone] - rank[b.item.tone] || a.i - b.i)
    .map(({ item }) => item);
}

/** Splits the list into what's showing and what's been dismissed with ✕. */
export function splitDismissed(
  items: NeedsYouItem[],
  dismissed: string[]
): { shown: NeedsYouItem[]; dismissed: NeedsYouItem[] } {
  const hidden = new Set(dismissed);
  return {
    shown: items.filter((i) => !hidden.has(i.key)),
    dismissed: items.filter((i) => hidden.has(i.key)),
  };
}
