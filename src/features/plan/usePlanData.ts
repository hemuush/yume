import { useCallback, useEffect, useRef, useState } from 'react';
import { listCardCycles } from '@/db/cardCycles';
import { listAccounts, listCategories } from '@/db/ledger';
import { getLoanProgress, listLoans, listPendingLoanPayments } from '@/db/loans';
import { listLaterEntries } from '@/db/laterEntries';
import { listPaidScheduled } from '@/db/paidScheduled';
import { listRecurringRules } from '@/db/recurring';
import { getDefaultCurrency } from '@/db/settings';
import { keepFieldsIfEqual } from '@/lib/stableData';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { addDaysToIsoDate } from '@/lib/date';
import { usePrivacy } from '@/theme/PrivacyContext';
import { buildPlanData, planWindow, type PlanData } from './planData';

export function usePlanData() {
  const { hideAmounts } = usePrivacy();
  const [data, setData] = useState<PlanData | null>(null);
  // While amounts are hidden, a reload may follow a category turned private: nothing shows until it has been read.
  const [privacyRead, setPrivacyRead] = useState(false);
  const request = useRef(0);
  const loadPlan = useCallback(async () => {
    const call = ++request.current;
    const { today, until } = planWindow();
    if (hideAmounts) setPrivacyRead(false);
    const [rules, loans, progress, categories, accounts, cardCycles, currency, loanPayments, later] =
      await Promise.all([
        listRecurringRules(),
        listLoans(),
        getLoanProgress(),
        listCategories(true),
        listAccounts(),
        listCardCycles(),
        getDefaultCurrency(),
        // To the end of the month too, which on the 1st of a long month is past the 30 days listed.
        listPendingLoanPayments(addDaysToIsoDate(until, 1)),
        listLaterEntries(today),
      ]);
    const paid = await listPaidScheduled(`${today.slice(0, 7)}-01`, today, currency).catch(() => null);
    if (call !== request.current) return;
    setPrivacyRead(true);
    const next = buildPlanData({
      hideAmounts,
      rules,
      loans,
      progress,
      categories,
      accounts,
      cardCycles,
      currency,
      loanPayments,
      later,
      paid,
      today,
    });
    setData((prev) => keepFieldsIfEqual(prev, next));
  }, [hideAmounts]);
  const { loadError, reload } = useScreenLoad(loadPlan);
  useEffect(
    () => () => {
      request.current++;
    },
    []
  );
  const scoped = data?.hideAmounts === hideAmounts && (!hideAmounts || privacyRead) ? data : null;
  return { scoped, loadError, reload };
}
