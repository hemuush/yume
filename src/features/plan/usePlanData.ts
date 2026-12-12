import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listBudgetsForMonth } from '@/db/budgets';
import { listCardCycles } from '@/db/cardCycles';
import { listAccounts, listCategories } from '@/db/ledger';
import { getLoanProgress, listLoans, listPendingLoanPayments } from '@/db/loans';
import { listPeople } from '@/db/people';
import { listRecurringRules } from '@/db/recurring';
import { listSavingsGoals } from '@/db/savingsGoals';
import { getDefaultCurrency } from '@/db/settings';
import { keepFieldsIfEqual } from '@/lib/stableData';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { usePrivacy } from '@/theme/PrivacyContext';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { onTransactionsChanged } from '@/lib/dataEvents';
import { buildPlanCollections, buildPlanData, planWindow, type PlanData } from './planData';

export function usePlanData() {
  const { hideAmounts } = usePrivacy();
  const [data, setData] = useState<PlanData | null>(null);
  const [categoryScope, setCategoryScope] = useState<string | null>(null);
  const [collections, setCollections] = useState<{
    key: string;
    fields: ReturnType<typeof buildPlanCollections>;
  } | null>(null);
  const request = useRef(0);
  const loadPlan = useCallback(async () => {
    const call = ++request.current;
    const { today, until } = planWindow();
    if (hideAmounts) setCategoryScope(null);
    const [rules, loans, progress, categories, accounts, cardCycles, currency, loanPayments] =
      await Promise.all([
        listRecurringRules(),
        listLoans(),
        getLoanProgress(),
        listCategories(true),
        listAccounts(),
        listCardCycles(),
        getDefaultCurrency(),
        listPendingLoanPayments(until),
      ]);
    if (call !== request.current) return;
    const privacyScope = hideAmounts
      ? JSON.stringify(categories.map(({ id, parentId, isSensitive }) => [id, parentId, isSensitive]))
      : '';
    setCategoryScope(privacyScope);
    const next = buildPlanData({
      hideAmounts,
      budgets: [],
      goals: [],
      rules,
      loans,
      progress,
      people: [],
      categories,
      accounts,
      cardCycles,
      currency,
      loanPayments,
      today,
    });
    setData((prev) => keepFieldsIfEqual(prev, next));
    // The forecast above has every cash-flow input. These collections only feed additional sections.
    await new Promise<void>((resolve) => runWhenIdle(resolve, 250));
    if (call !== request.current) return;
    const [budgets, goals, people] = await Promise.all([
      listBudgetsForMonth(today.slice(0, 7), hideAmounts),
      listSavingsGoals(),
      listPeople(),
    ]);
    if (call !== request.current) return;
    const key = `${hideAmounts}:${currency}:${today}:${privacyScope}`;
    const fields = buildPlanCollections({ budgets, goals, people });
    setCollections((prev) => keepFieldsIfEqual(prev, { key, fields }));
  }, [hideAmounts]);
  // Time changes the 30-day window even when nobody writes to the ledger.
  const { loadError, reload } = useScreenLoad(loadPlan);
  useFocusEffect(useCallback(() => onTransactionsChanged(() => void reload()), [reload]));
  useEffect(
    () => () => {
      request.current++;
    },
    []
  );
  const currentKey =
    data?.hideAmounts === hideAmounts && (!hideAmounts || categoryScope !== null)
      ? `${hideAmounts}:${data.currency}:${data.today}:${hideAmounts ? categoryScope : ''}`
      : null;
  const collectionFields = collections && collections.key === currentKey ? collections.fields : null;
  const scoped = useMemo(
    () => (data && currentKey !== null ? (collectionFields ? { ...data, ...collectionFields } : data) : null),
    [data, currentKey, collectionFields]
  );
  return {
    hideAmounts,
    scoped,
    collectionsReady: collectionFields != null,
    loadError,
    reload,
  };
}
