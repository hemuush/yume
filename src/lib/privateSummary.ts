import type { CategoryBreakdownItem, PeriodComparison, PeriodSummary } from '@/db/reports';
import type { Category, TransactionType } from '@/types';

function changePct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function sensitiveTotal(items: CategoryBreakdownItem[]): number {
  return items.reduce((sum, i) => (i.isSensitive ? sum + i.totalMinor : sum), 0);
}

/** One period as it reads with "hide savings & investment amounts" on — see privateComparison. */
export function privateSummary(s: PeriodSummary, hide: boolean): PeriodSummary {
  return hide ? withoutSensitiveCategories(s) : s;
}

function withoutSensitiveCategories(s: PeriodSummary): PeriodSummary {
  const { excessRefundMinor = 0, sensitiveRefundMinor = 0, ...visible } = s;
  const signed =
    s.expenseMinor - excessRefundMinor - sensitiveTotal(s.categoryBreakdown) + sensitiveRefundMinor;
  const expenseMinor = Math.max(0, signed);
  const incomeMinor = Math.max(0, s.incomeMinor - sensitiveTotal(s.incomeBreakdown));
  return {
    ...visible,
    ...(signed < 0 ? { excessRefundMinor: -signed } : {}),
    expenseMinor,
    incomeMinor,
    netMinor: incomeMinor - expenseMinor - s.savingsContributionMinor,
    categoryBreakdown: s.categoryBreakdown.filter((i) => !i.isSensitive),
    incomeBreakdown: s.incomeBreakdown.filter((i) => !i.isSensitive),
  };
}

/**
 * Period comparison with "hide savings & investment amounts" on: sensitive categories leave both periods —
 * rows and totals, so nothing can be subtracted back to savings. Returns the input if nothing is hidden.
 */
export function privateComparison(cmp: PeriodComparison, hide: boolean): PeriodComparison;
export function privateComparison(cmp: PeriodComparison | null, hide: boolean): PeriodComparison | null;
export function privateComparison(cmp: PeriodComparison | null, hide: boolean): PeriodComparison | null {
  if (!cmp || !hide) return cmp;
  const current = withoutSensitiveCategories(cmp.current);
  const previous = withoutSensitiveCategories(cmp.previous);
  return {
    ...cmp,
    current,
    previous,
    incomeChangePct: changePct(current.incomeMinor, previous.incomeMinor),
    expenseChangePct: changePct(current.expenseMinor, previous.expenseMinor),
  };
}

/**
 * Whether an entry or recurring rule counts as savings/investments for "hide savings & investment amounts":
 * spending or income in a sensitive category, or a transfer into or out of a savings account.
 */
export function isSavingsEntry(
  tx: { type: TransactionType; accountId: string; toAccountId: string | null; categoryId: string | null },
  categoriesById: ReadonlyMap<string, Category>,
  savingsAccountIds: ReadonlySet<string>
): boolean {
  if (tx.type === 'transfer') {
    return savingsAccountIds.has(tx.accountId) || (!!tx.toAccountId && savingsAccountIds.has(tx.toAccountId));
  }
  const category = tx.categoryId ? categoriesById.get(tx.categoryId) : undefined;
  // Incomplete metadata must not turn a private entry public while a screen loads historical records.
  if (tx.categoryId && !category) return true;
  if (category?.parentId && !categoriesById.has(category.parentId)) return true;
  return (
    !!category &&
    !!(category.isSensitive || (category.parentId && categoriesById.get(category.parentId)?.isSensitive))
  );
}
