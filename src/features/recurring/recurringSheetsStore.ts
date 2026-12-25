import type { SubscriptionSuggestion } from '@/db/subscriptions';
import { createValueStore, useStoreValue } from '@/lib/valueStore';
import type { RecurringRule } from '@/types';

/** Which of the Recurring page's sheets are open, and for what. */
export interface RecurringSheetsState {
  /** The rule being edited. */
  rule: RecurringRule | null;
  /** "Make recurring" on a suggestion: the form, filled in from it. */
  suggestion: SubscriptionSuggestion | null;
}

const CLOSED: RecurringSheetsState = {
  rule: null,
  suggestion: null,
};

/**
 * The Recurring page's sheets, kept outside React state: opening or closing one redraws the sheets alone, not the hero
 * and the rules behind them.
 */
export function createRecurringSheets() {
  const store = createValueStore(CLOSED);
  const set = (next: Partial<RecurringSheetsState>) => store.set((prev) => ({ ...prev, ...next }));
  return {
    get: store.get,
    subscribe: store.subscribe,
    openRule: (rule: RecurringRule) => set({ rule }),
    fromSuggestion: (suggestion: SubscriptionSuggestion) => set({ suggestion }),
    /** The rule form is put away, whichever way it was opened. */
    closeForm: () => set({ rule: null, suggestion: null }),
    /** The rule being edited is gone (deleted): only its form closes. */
    closeEditing: () => set({ rule: null }),
  };
}

export type RecurringSheets = ReturnType<typeof createRecurringSheets>;

export function useRecurringSheets(sheets: RecurringSheets): RecurringSheetsState {
  return useStoreValue(sheets);
}
