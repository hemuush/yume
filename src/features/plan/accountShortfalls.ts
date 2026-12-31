import type { Account, Loan, LoanPayment, RecurringRule } from '@/types';
import { addDaysToIsoDate } from '@/lib/date';
import { recurringRulesInCurrency } from '@/lib/recurringScope';
import { buildDueItems, PLAN_DAYS, type PlanDueItem } from './planOverview';
import { isRunwayAccount } from './runway';
import type { LaterEntry } from '@/db/laterEntries';

export type FundingInputs = {
  accounts: Account[];
  rules: RecurringRule[];
  currency: string;
  loans: Loan[];
  /** Entries already recorded for a later day; the balances don't hold them yet. */
  later?: LaterEntry[];
};
export type AccountShortfall = {
  accountId: string;
  name: string;
  date: string;
  amountMinor: number;
  availableMinor: number;
  dueMinor: number;
  currency: string;
  canTransfer: boolean;
};

// First negative closing balance caused by a scheduled debit on each account.
// Never guess the paying bank for an unlinked EMI or a credit card statement.
export function accountShortfalls(
  { accounts, rules, loans, currency, later = [] }: FundingInputs,
  payments: LoanPayment[],
  today: string,
  scheduled?: PlanDueItem[]
) {
  const until = addDaysToIsoDate(today, PLAN_DAYS - 1);
  const live = accounts.filter((a) => !a.archived && a.currency === currency);
  const spending = live.filter((a) => isRunwayAccount(a, currency));
  const changes = new Map(spending.map((a) => [a.id, new Map<string, number>()]));
  const add = (id: string | null, date: string, amount: number) => {
    if (!id || date > until || (date < today && amount > 0)) return;
    const days = changes.get(id);
    if (!days) return;
    const day = date < today ? today : date;
    days.set(day, (days.get(day) ?? 0) + amount);
  };
  for (const entry of later) add(entry.accountId, entry.date, entry.amountMinor);
  const active = recurringRulesInCurrency(rules, live, currency);
  const byId = new Map(active.map((r) => [r.id, r]));
  const runs =
    scheduled ??
    buildDueItems(
      [],
      active.map((r) => ({ ...r, label: '' })),
      [],
      until
    );
  const seenRuns = new Set<string>();
  for (const run of runs) {
    if (!run.ruleId) continue;
    const occurrence = run.ruleId + ':' + run.dueDate;
    if (seenRuns.has(occurrence)) continue;
    seenRuns.add(occurrence);
    const r = byId.get(run.ruleId);
    if (!r?.active) continue;
    // Typed in already: the balance or the later entries hold it.
    if (r.handEntered && run.dueDate === r.nextRunDate) continue;
    add(r.accountId, run.dueDate, r.type === 'income' ? run.amountMinor : -run.amountMinor);
    if (r.type === 'transfer') add(r.toAccountId, run.dueDate, run.amountMinor);
  }
  const linked = new Map(
    loans
      .filter((l) => l.direction === 'borrowed' && l.status !== 'closed')
      .map((l) => [l.id, l.linkedAccountId])
  );
  const seenPayments = new Set<string>();
  for (const p of payments) {
    if ((p.status !== 'pending' && p.status !== 'overdue') || seenPayments.has(p.id)) continue;
    seenPayments.add(p.id);
    add(linked.get(p.loanId) ?? null, p.dueDate, -p.emiAmountMinor);
  }
  const gaps: AccountShortfall[] = [];
  for (const a of spending) {
    let balance = a.currentBalanceMinor;
    const days = changes.get(a.id)!;
    for (const date of [...days.keys()].sort()) {
      const delta = days.get(date)!;
      balance += delta;
      if (delta < 0 && balance < 0) {
        gaps.push({
          accountId: a.id,
          name: a.name,
          date,
          amountMinor: -balance,
          availableMinor: balance - delta,
          dueMinor: -delta,
          currency,
          canTransfer: spending.length > 1,
        });
        break;
      }
    }
  }
  return gaps.sort((a, b) => a.date.localeCompare(b.date));
}
