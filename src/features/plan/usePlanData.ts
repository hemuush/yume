import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listBudgetsForMonth } from '@/db/budgets';
import { listCardCycles } from '@/db/cardCycles';
import { listAccounts, listCategories } from '@/db/ledger';
import { getLoanProgress, listLoans, listPendingLoanPayments } from '@/db/loans';
import { listPeople } from '@/db/people';
import { getCategoryMonthlyAverages, getDailyGoalStreakSeries } from '@/db/reports';
import { listRecurringRules } from '@/db/recurring';
import { listSavingsGoals } from '@/db/savingsGoals';
import { getDailySpendingGoal, getDefaultCurrency } from '@/db/settings';
import { keepFieldsIfEqual, keepIfEqual } from '@/lib/stableData';
import { useScreenLoad } from '@/hooks/useScreenLoad';
import { usePrivacy } from '@/theme/PrivacyContext';
import { runWhenIdle } from '@/lib/runWhenIdle';
import { onTransactionsChanged } from '@/lib/dataEvents';
import {
  buildPlanCollections,
  buildPlanData,
  buildPlanInsights,
  planWindow,
  type PlanData,
} from './planData';

/**
 * What the Plan page shows, and keeping it current (on focus after a write, on a new day, and on `reload`): everything it
 * reads, worked out by `buildPlanData`. Whatever a reload did not change stays the very same object, so the parts of
 * the page that compare their props redraw only for what moved; `version` still counts every load, for the parts that read
 * something of their own when the page reloads. `scoped` is the data when it was worked out for the privacy setting now
 * on, and null while it is for the other one.
 */
export function usePlanData() {
  const { hideAmounts } = usePrivacy();
  const [data, setData] = useState<PlanData | null>(null);
  const [version, setVersion] = useState(0);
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
      dailyGoal: null,
      averages: [],
      cardCycles,
      streak: null,
      currency,
      loanPayments,
      today,
    });
    setData((prev) => {
      if (prev?.hideAmounts !== hideAmounts || prev.currency !== currency || prev.today !== today)
        return keepFieldsIfEqual(prev, next);
      return keepFieldsIfEqual(prev, {
        ...next,
        dailyGoalMinor: prev.dailyGoalMinor,
        habit: prev.habit,
        // Category changes can affect display eligibility for the previous suggestion.
        whatIf: keepIfEqual(prev.categories, categories) === prev.categories ? prev.whatIf : null,
      });
    });
    setVersion((n) => n + 1);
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

    const dailyGoalRead = getDailySpendingGoal().catch(() => null);
    void Promise.all([
      getCategoryMonthlyAverages(3).catch(() => []),
      dailyGoalRead,
      dailyGoalRead.then((goal) =>
        goal == null ? null : getDailyGoalStreakSeries(goal, 5, today, hideAmounts).catch(() => null)
      ),
    ]).then(([averages, dailyGoal, streak]) => {
      if (call !== request.current) return;
      const insights = buildPlanInsights(
        { hideAmounts, averages, dailyGoal, streak },
        new Map(categories.map((category) => [category.id, category]))
      );
      setData((prev) => (prev ? keepFieldsIfEqual(prev, { ...prev, ...insights }) : prev));
    });
  }, [hideAmounts]);
  // Time changes the 30-day window even when nobody writes to the ledger.
  const { loaded, loadError, reload } = useScreenLoad(loadPlan);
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
    data,
    scoped,
    collectionsReady: collectionFields != null,
    version,
    loaded,
    loadError,
    reload,
  };
}
