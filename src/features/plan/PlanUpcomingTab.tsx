import { memo, useCallback, type RefObject } from 'react';
import { View } from 'react-native';
import { Section } from '@/components/Section';
import { SegmentedControl } from '@/components/SegmentedControl';
import RecurringWorkspace from '@/features/recurring/RecurringWorkspace';
import { ComingUpSection } from './ComingUpSection';
import type { PlanActions } from './planActions';
import type { PlanData } from './planData';
import { PLAN_DAYS } from './planOverview';
import { UpcomingDates, type UpcomingSelection } from './UpcomingDates';

export type UpcomingView = 'schedule' | 'rules';
const UPCOMING_VIEWS: { label: string; value: UpcomingView }[] = [
  { label: 'Schedule', value: 'schedule' },
  { label: 'Recurring rules', value: 'rules' },
];

/** Shows dated cash movements and opens rule management within the same Plan tab. */
export const PlanUpcomingTab = memo(function PlanUpcomingTab({
  data,
  actions,
  reload,
  recurringRefreshRef,
  selection,
  onSelectionChange,
  view,
  onViewChange,
}: {
  data: PlanData;
  actions: PlanActions;
  reload: () => Promise<void>;
  recurringRefreshRef: RefObject<(() => Promise<void>) | null>;
  selection: UpcomingSelection;
  onSelectionChange: (selection: UpcomingSelection) => void;
  view: UpcomingView;
  onViewChange: (view: UpcomingView) => void;
}) {
  const { open, openDetail, payEmi } = actions;
  const { schedule, today } = data;
  const renderDays = useCallback<NonNullable<Parameters<typeof UpcomingDates>[0]['renderDays']>>(
    (days, mode) => (
      <ComingUpSection
        flow={mode === 'income' ? 'in' : 'out'}
        groups={days.map((day) => ({
          date: day.date,
          outMinor: mode === 'income' ? day.inMinor : day.outMinor,
          items: day.items.filter((item) =>
            mode === 'income'
              ? item.kind === 'income' || item.transfer?.flow === 'in'
              : item.kind === 'emi' || item.kind === 'bill' || item.transfer?.flow === 'out'
          ),
        }))}
        today={today}
        onOpen={open}
        onPay={payEmi}
        onLoan={(id) => openDetail('loan', id)}
        onRule={(id) => openDetail('rule', id)}
      />
    ),
    [today, open, payEmi, openDetail]
  );
  return (
    <>
      <View style={{ marginHorizontal: 16, marginTop: 8 }}>
        <SegmentedControl ledgerStyle options={UPCOMING_VIEWS} value={view} onChange={onViewChange} />
      </View>
      {view === 'schedule' ? (
        <Section compact title="Upcoming payments" subtitle={`Next ${PLAN_DAYS} days`}>
          <UpcomingDates
            runway={schedule}
            currency={data.currency}
            today={today}
            renderDays={renderDays}
            selection={selection}
            onSelectionChange={onSelectionChange}
          />
        </Section>
      ) : (
        <RecurringWorkspace
          onAdd={() => openDetail('new-rule', '')}
          onChanged={reload}
          refreshRef={recurringRefreshRef}
        />
      )}
    </>
  );
});
