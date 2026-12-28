import type { SubscriptionSuggestion } from '@/db/subscriptions';
import type { RecurringRule } from '@/types';
import { createRecurringSheets } from './recurringSheetsStore';

const rule = { id: 'r1' } as RecurringRule;
const suggestion = { key: 's1' } as SubscriptionSuggestion;

describe('the Recurring page sheets', () => {
  it('starts with everything closed', () => {
    expect(createRecurringSheets().get()).toEqual({
      rule: null,
      suggestion: null,
    });
  });

  it('opens the rule form for a rule or for a suggestion, and closes it whichever it was', () => {
    const sheets = createRecurringSheets();
    sheets.openRule(rule);
    expect(sheets.get().rule).toBe(rule);
    sheets.closeForm();
    sheets.fromSuggestion(suggestion);
    expect(sheets.get().suggestion).toBe(suggestion);
    sheets.closeForm();
    expect(sheets.get()).toMatchObject({ rule: null, suggestion: null });
  });

  it('closes only the rule being edited when it is deleted', () => {
    const sheets = createRecurringSheets();
    sheets.openRule(rule);
    sheets.fromSuggestion(suggestion);
    sheets.closeEditing();
    expect(sheets.get()).toEqual({ rule: null, suggestion });
  });
});
