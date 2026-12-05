import { memo, useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { formatMoney } from '@/lib/money';
import { weekdayDayMonth } from '@/lib/dateLabels';
import { Section } from '@/components/Section';
import { PendingRefunds } from '@/features/transactions/PendingRefunds';
import type { PlanActions } from './planActions';
import type { PlanData } from './planData';
import { PLAN_DAYS } from './planOverview';
import { MonthlyPlanCheck } from './MonthlyPlanCheck';
import { PlanOverviewPanels } from './PlanOverviewPanels';
import { PlanPeopleHabit } from './PlanPeopleHabit';
import { ComingUpSection } from './ComingUpSection';
import { RunwayCard } from './RunwayCard';

/** Overview brings the next cash decisions and collection summaries together. */
const Runway = memo(RunwayCard);
const Panels = memo(PlanOverviewPanels);
const Check = memo(MonthlyPlanCheck);
const PeopleHabit = memo(PlanPeopleHabit);

export const PlanOverviewTab = memo(function PlanOverviewTab({
  data,
  collectionsReady,
  hideAmounts,
  refreshToken,
  actions,
}: {
  data: PlanData;
  collectionsReady: boolean;
  hideAmounts: boolean;
  /** Changes with each load of the page: the pending refunds read their own data again. */
  refreshToken: object;
  actions: PlanActions;
}) {
  const { open, openDetail, selectTab, openRefund, payEmi } = actions;
  const viewPayments = useCallback(() => selectTab('upcoming', 'all'), [selectTab]);
  const viewDay = useCallback((date: string) => selectTab('upcoming', date), [selectTab]);
  const addAccount = useCallback(() => openDetail('new-account', ''), [openDetail]);
  const openBudget = useCallback((id: string) => openDetail('budget', id), [openDetail]);
  const openPeople = useCallback(() => open('/people'), [open]);
  const openPerson = useCallback((id: string) => openDetail('person', id), [openDetail]);
  const openGarden = useCallback(() => open('/garden'), [open]);
  const openLoan = useCallback((id: string) => openDetail('loan', id), [openDetail]);
  const openRule = useCallback((id: string) => openDetail('rule', id), [openDetail]);
  const next = useMemo(
    () =>
      data.schedule.days
        .filter((day) => day.outMinor > 0)
        .map((day) => {
          const items = day.items.filter(
            (item) =>
              item.dueDate >= data.today &&
              (item.kind === 'bill' || item.kind === 'emi' || item.transfer?.flow === 'out')
          );
          return { date: day.date, items, outMinor: items.reduce((sum, item) => sum + item.amountMinor, 0) };
        })
        .find((day) => day.items.length > 0),
    [data.schedule.days, data.today]
  );
  const money = (minor: number) => formatMoney(minor, data.currency);
  const checkInput = useMemo(
    () => ({
      categories: data.categories,
      accounts: data.accounts,
      rules: data.ruleDetails,
      budgets: data.budgetDetails.map((b) => ({
        categoryId: b.budget.categoryId,
        limitMinor: b.effectiveLimitMinor,
      })),
      goals: data.goals,
      loans: data.loans.rows,
      today: data.today,
    }),
    [data]
  );
  return (
    <>
      <Runway
        // Next payments below already opens the schedule; the link here is for when there are none to show.
        onViewPayments={next ? undefined : viewPayments}
        onViewDay={viewDay}
        dueSoon={data.dueSoon}
        runway={data.runway}
        hasAccounts={data.hasAccounts}
        days={PLAN_DAYS}
        onAddAccount={addAccount}
      />
      <Check refreshToken={refreshToken} currency={data.currency} hidden={hideAmounts} input={checkInput} />
      <Panels
        budgets={data.budgets}
        groups={data.dueGroups}
        today={data.today}
        onTab={selectTab}
        onBudget={openBudget}
      />
      {next && (
        <Section
          compact
          title="Next payments"
          subtitle={`${weekdayDayMonth(next.date)} · ${next.items.length} ${next.items.length === 1 ? 'payment' : 'payments'} · ${money(next.outMinor)} due`}
          actionLabel="View day"
          onSeeAll={() => viewDay(next.date)}
        >
          <ComingUpSection
            preview
            limit={2}
            groups={[next]}
            today={data.today}
            onOpen={open}
            onLoan={openLoan}
            onRule={openRule}
            onPay={payEmi}
          />
        </Section>
      )}
      <View style={{ marginHorizontal: 16 }}>
        <PendingRefunds summaryOnly refreshToken={refreshToken} onOpen={openRefund} />
      </View>
      {collectionsReady && (
        <Section compact title="People & habit">
          <PeopleHabit
            people={data.people}
            topPeople={data.topPeople}
            habit={data.habit}
            goalMinor={data.dailyGoalMinor}
            onPeople={openPeople}
            onPerson={openPerson}
            onGarden={openGarden}
          />
        </Section>
      )}
    </>
  );
});
