import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listCardCycles } from '@/db/cardCycles';
import { getLoanProgress, listLoans } from '@/db/loans';
import { listRecurringRules } from '@/db/recurring';
import { getDefaultCurrency } from '@/db/settings';
import { billDaysIn, buildUpcomingItems } from '@/features/home/upcomingItems';
import { buildLoansSummary } from '@/features/plan/planOverview';
import { savingsAccountIdsOf } from '@/lib/account';
import { isSavingsEntry } from '@/lib/privateSummary';
import { recurringRulesInCurrency } from '@/lib/recurringScope';
import type { Account, Category, Transaction } from '@/types';

/**
 * The days of `month` with money to pay (an EMI, a recurring payment, a card bill), for the calendar's dots. Read
 * from the same schedules as Home's ring, so the two mark the same days. Nothing is read while `month` is null.
 */
export function useActivityBillDays({
  month,
  accounts,
  categories,
  investmentIds,
  hideAmounts,
  transactions,
}: {
  /** YYYY-MM, or null while no calendar needs them. */
  month: string | null;
  accounts: Account[];
  categories: Category[];
  investmentIds: ReadonlySet<string>;
  hideAmounts: boolean;
  /** Read again whenever the entries are: paying a bill moves its next date. */
  transactions: Transaction[];
}): ReadonlySet<string> {
  // Held as one string, so an unchanged answer redraws nothing.
  const [found, setFound] = useState('');
  useFocusEffect(
    useCallback(() => {
      if (!month) return;
      let live = true;
      const read = async () => {
        const [loans, progress, rules, cardBills, currency] = await Promise.all([
          listLoans(),
          getLoanProgress(),
          listRecurringRules(),
          listCardCycles(),
          getDefaultCurrency(),
        ]);
        const savingsIds = savingsAccountIdsOf(accounts);
        const categoriesById = new Map(categories.map((c) => [c.id, c]));
        const upcoming = buildUpcomingItems({
          investmentIds,
          loans: buildLoansSummary(
            loans.filter((loan) => loan.status !== 'closed'),
            progress
          ).rows.flatMap((row) =>
            row.direction === 'borrowed' && row.nextDueDate && row.nextEmiMinor != null
              ? [{ id: row.id, name: row.name, nextDueDate: row.nextDueDate, nextEmiMinor: row.nextEmiMinor }]
              : []
          ),
          cardBills,
          rules: recurringRulesInCurrency(
            hideAmounts ? rules.filter((r) => !isSavingsEntry(r, categoriesById, savingsIds)) : rules,
            accounts,
            currency
          ),
          // Only the dates are used here, never the names.
          accountName: () => undefined,
          categoryName: () => undefined,
        });
        const days = billDaysIn(upcoming, month)
          .sort((a, b) => a - b)
          .map((day) => `${month}-${String(day).padStart(2, '0')}`);
        if (live) setFound(days.join(','));
      };
      // The dots are extra: a failed read leaves the calendar as it was.
      read().catch(() => undefined);
      return () => {
        live = false;
      };
      // `transactions` is not read here: a change to the ledger is what asks for the dots again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [month, accounts, categories, investmentIds, hideAmounts, transactions])
  );
  return useMemo(
    () => new Set(month ? found.split(',').filter((day) => day.startsWith(month)) : []),
    [month, found]
  );
}
