import { theme } from '@/constants/theme';
import { budgetPace } from '@/lib/pace';
import type { BudgetProgress } from '@/db/budgets';

export type BudgetRowState = 'ok' | 'ahead' | 'over';

/** Over its limit, ahead of an even pace (the current month only), or neither. */
export function budgetState(progress: BudgetProgress, today: string): BudgetRowState {
  if (progress.overBudget) return 'over';
  const current = progress.budget.periodMonth === today.slice(0, 7);
  return current && budgetPace(progress.percentUsed / 100, today).state === 'ahead' ? 'ahead' : 'ok';
}

/** The colour of the words that say a budget's state. Read while drawing, so it follows the colour mode. */
export function stateColor(state: Exclude<BudgetRowState, 'ok'>): string {
  return state === 'over' ? theme.colors.expenseText : theme.colors.warnInk;
}

/** Its bar: the one blue until the limit is passed, as in `LimitMeter`. Being ahead of pace is said in words. */
export function stateBar(state: BudgetRowState): string {
  return state === 'over' ? theme.colors.expenseText : theme.colors.data;
}

/** Over first (the largest overage leading), then ahead of pace (the fullest leading), then the rest. */
export function orderBudgets(budgets: BudgetProgress[], today: string): BudgetProgress[] {
  const over: BudgetProgress[] = [];
  const ahead: BudgetProgress[] = [];
  const ok: BudgetProgress[] = [];
  const groups = { over, ahead, ok };
  for (const budget of budgets) groups[budgetState(budget, today)].push(budget);
  over.sort((a, b) => a.remainingMinor - b.remainingMinor);
  ahead.sort((a, b) => b.percentUsed - a.percentUsed);
  return [...over, ...ahead, ...ok];
}
