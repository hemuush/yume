/** A widget being drawn or a finished restore brings the budgets into the month before the entries that count against them. */
const calls: string[] = [];
jest.mock('@/db/budgetCarry', () => ({ carryBudgetsForward: jest.fn() }));
jest.mock('@/db/recurring', () => ({ runDueRecurringRules: jest.fn() }));
jest.mock('./dataEvents', () => ({ emitTransactionsChanged: jest.fn() }));

import { carryBudgetsForward } from '@/db/budgetCarry';
import { runDueRecurringRules } from '@/db/recurring';
import { emitTransactionsChanged } from './dataEvents';
import { catchUpScheduledEntries } from './scheduledCatchUp';

const carried = (n: number) =>
  jest.mocked(carryBudgetsForward).mockImplementation(async () => (calls.push('budgets'), n));
const posted = (n: number) =>
  jest.mocked(runDueRecurringRules).mockImplementation(async () => (calls.push('entries'), n));

beforeEach(() => {
  calls.length = 0;
});

it('carries budgets first, and tells open screens when only budgets changed', async () => {
  carried(2);
  posted(0);
  expect(await catchUpScheduledEntries()).toBe(0);
  expect(calls).toEqual(['budgets', 'entries']);
  expect(emitTransactionsChanged).toHaveBeenCalledTimes(1);
});

it('says nothing when nothing changed', async () => {
  carried(0);
  posted(0);
  await catchUpScheduledEntries();
  expect(emitTransactionsChanged).not.toHaveBeenCalled();
});

it('still records entries when the budgets cannot be carried over', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(carryBudgetsForward).mockRejectedValue(new Error('locked'));
  posted(3);
  expect(await catchUpScheduledEntries()).toBe(3);
  expect(emitTransactionsChanged).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});
