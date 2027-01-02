import { memo, useCallback, useMemo, type RefObject } from 'react';
import RecurringWorkspace from '@/features/recurring/RecurringWorkspace';
import { ComingUpSection } from './ComingUpSection';
import type { PlanActions } from './planActions';
import type { PlanData } from './planData';
import { isMoneyIn } from './runway';
import { UpcomingDates, type UpcomingSelection } from './UpcomingDates';

/** Shows the dated schedule, followed by rules and suggestions that have no row in it. */
export const PlanUpcomingTab = memo(function PlanUpcomingTab({
  data,
  actions,
  reload,
  recurringRefreshRef,
  selection,
  onSelectionChange,
  pickerOpen,
  onPickerClose,
}: {
  data: PlanData;
  actions: PlanActions;
  reload: () => Promise<void>;
  recurringRefreshRef: RefObject<(() => Promise<void>) | null>;
  selection: UpcomingSelection;
  onSelectionChange: (selection: UpcomingSelection) => void;
  /** The month grid, opened from the header. */
  pickerOpen?: boolean;
  onPickerClose?: () => void;
}) {
  const { open, openDetail, payEmi } = actions;
  const { schedule, today } = data;
  const scheduledRuleIds = useMemo(() => {
    const ids = new Set<string>();
    for (const day of schedule.days) {
      for (const item of day.items) {
        if (item.ruleId && item.amountMinor > 0) ids.add(item.ruleId);
      }
    }
    return ids;
  }, [schedule]);
  const renderDays = useCallback<NonNullable<Parameters<typeof UpcomingDates>[0]['renderDays']>>(
    (days, mode) => (
      <ComingUpSection
        groups={days.map((day) => ({
          date: day.date,
          outMinor: mode === 'income' ? day.inMinor : day.outMinor,
          items: day.items.filter((item) => isMoneyIn(item) === (mode === 'income')),
        }))}
        today={today}
        onOpen={open}
        onPay={payEmi}
        onLoan={(id) => openDetail('loan', id)}
        onRule={(id) => openDetail('rule', id)}
        onRecord={(id) => openDetail('record', id)}
      />
    ),
    [today, open, payEmi, openDetail]
  );
  return (
    <>
      <UpcomingDates
        runway={schedule}
        shortfalls={data.shortfalls}
        currency={data.currency}
        today={today}
        renderDays={renderDays}
        selection={selection}
        onSelectionChange={onSelectionChange}
        onAdd={() => openDetail('new-rule', '')}
        paid={data.paidThisMonth}
        leftThisMonthMinor={data.leftThisMonthMinor}
        pickerOpen={pickerOpen}
        onPickerClose={onPickerClose}
      />
      <RecurringWorkspace
        scheduledRuleIds={scheduledRuleIds}
        onChanged={reload}
        refreshRef={recurringRefreshRef}
      />
    </>
  );
});
