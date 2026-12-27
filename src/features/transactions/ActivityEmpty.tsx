import { pushOnce } from '@/lib/pushOnce';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { openAdd } from '@/lib/openAdd';
import { emptyPeriodTitle } from './transactions.helpers';
import type { LoadedPeriod } from './useActivityLedger';

/** Why the list has nothing in it, and what to do about it: the same Suu empty state as every other screen. */
export function ActivityEmpty({
  hasAccounts,
  hasEntries,
  hasDays,
  loadFailed,
  loadedPeriod,
  periodIsCurrent,
  periodTitle,
  todayDate,
  onClearFilters,
  onGoToToday,
}: {
  hasAccounts: boolean;
  /** The period has entries, before the filters. */
  hasEntries: boolean;
  /** Something is left to list after them. */
  hasDays: boolean;
  loadFailed: boolean;
  loadedPeriod: LoadedPeriod;
  periodIsCurrent: boolean;
  periodTitle: string;
  todayDate: Date;
  onClearFilters: () => void;
  onGoToToday: () => void;
}) {
  return (
    <>
      {!hasAccounts && !loadFailed && (
        <EmptyState scene="plan" title="No accounts yet" subtitle="Add one to start recording.">
          <PrimaryButton
            title="Manage accounts"
            variant="secondary"
            onPress={() => pushOnce({ pathname: '/profile', params: { tab: 'you' } })}
          />
        </EmptyState>
      )}
      {hasAccounts && hasEntries && !hasDays && (
        <EmptyState scene="search" title="No entries match these filters">
          <PrimaryButton title="Clear filters" variant="secondary" onPress={onClearFilters} />
        </EmptyState>
      )}
      {!loadFailed && hasAccounts && !hasDays && !hasEntries && (
        <EmptyState
          scene="ledger"
          title={emptyPeriodTitle({
            scope: loadedPeriod.scope,
            current: periodIsCurrent,
            title: periodTitle,
            from: loadedPeriod.fromDate,
            today: todayDate,
          })}
        >
          <PrimaryButton
            title={periodIsCurrent ? 'Add an entry' : 'Go to current period'}
            variant="secondary"
            onPress={periodIsCurrent ? () => void openAdd() : onGoToToday}
          />
        </EmptyState>
      )}
    </>
  );
}
