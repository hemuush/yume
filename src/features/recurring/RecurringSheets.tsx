import { memo, useMemo } from 'react';
import { dayOfIsoDate, nextMonthlyDateAfter, toLocalIsoDate } from '@/lib/date';
import type { Account, Category } from '@/types';
import { RuleModal } from './RuleModal';
import { useRecurringSheets, type RecurringSheets as RecurringSheetsStore } from './recurringSheetsStore';

/**
 * The sheet the Recurring page opens: the rule form, to edit or for "Make recurring" on a suggestion. What it is open for
 * lives in `sheets`, so the page behind does not redraw when it opens or closes.
 */
export const RecurringSheets = memo(function RecurringSheets({
  sheets,
  accounts,
  categories,
  reload,
}: {
  sheets: RecurringSheetsStore;
  accounts: Account[];
  categories: Category[];
  /** Reloads the page in place after something was saved or deleted in a sheet. */
  reload: () => Promise<void>;
}) {
  const { rule, suggestion } = useRecurringSheets(sheets);
  // Memoized: the form resets whenever its prefill changes identity, so a fresh object each render would wipe whatever
  // was typed.
  const prefill = useMemo(
    () =>
      suggestion
        ? {
            type: 'expense' as const,
            accountId: suggestion.accountId,
            toAccountId: null,
            categoryId: suggestion.categoryId,
            amountMinor: suggestion.amountMinor,
            note: suggestion.note,
            nextRunDate: nextMonthlyDateAfter(suggestion.date, toLocalIsoDate(new Date())),
            anchorDay: dayOfIsoDate(suggestion.date),
          }
        : undefined,
    [suggestion]
  );
  return (
    <RuleModal
      visible={!!rule || !!suggestion}
      editing={rule}
      accounts={accounts}
      categories={categories}
      prefill={prefill}
      onClose={sheets.closeForm}
      onSaved={async () => {
        sheets.closeForm();
        await reload();
      }}
      onDeleted={async () => {
        sheets.closeEditing();
        await reload();
      }}
    />
  );
});
