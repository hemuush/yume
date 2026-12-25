import { savingsAccountIdsOf } from '@/lib/account';
import { investmentIdsOf } from '@/lib/investment';
import { isSavingsEntry } from '@/lib/privateSummary';
import type { Account, Category, RecurringRule } from '@/types';
import { sortRunning } from './recurring.helpers';

/**
 * What the Recurring page shows, worked out from the rules. With "hide savings & investment amounts" on, a rule that is
 * one (a SIP, a transfer to savings) is `masked`.
 */
export function buildRecurringModel({
  rules,
  accounts,
  categories,
  hideAmounts,
}: {
  rules: RecurringRule[];
  accounts: Account[];
  categories: Category[];
  hideAmounts: boolean;
}) {
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const savingsIds = savingsAccountIdsOf(accounts);
  const masked = new Set(
    hideAmounts ? rules.filter((r) => isSavingsEntry(r, categoriesById, savingsIds)).map((r) => r.id) : []
  );
  return {
    categoriesById,
    masked,
    investIds: investmentIdsOf(accounts),
    /** Biggest first. */
    activeRules: sortRunning(rules.filter((r) => r.active)),
    pausedRules: rules.filter((r) => !r.active),
  };
}
