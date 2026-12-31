import { theme } from '@/constants/theme';
import { budgetPace } from '@/lib/pace';
import type { BudgetProgress } from '@/db/budgets';

export type BudgetRowState = 'ok' | 'ahead' | 'over';

/** The width of the amount column, the same on every row so the line for today runs straight down the list. */
export const AMOUNT_WIDTH = 96;

/** Over its limit, ahead of an even pace (the current month only), or neither. */
export function budgetState(progress: BudgetProgress, today: string): BudgetRowState {
  if (progress.overBudget) return 'over';
  const current = progress.budget.periodMonth === today.slice(0, 7);
  return current && budgetPace(progress.percentUsed / 100, today).state === 'ahead' ? 'ahead' : 'ok';
}

/** The solid colour of a budget's bar in each state. Read while drawing, so it follows the colour mode. */
export function stateColor(state: BudgetRowState): string {
  if (state === 'over') return theme.colors.expenseText;
  return state === 'ahead' ? theme.colors.warnInk : theme.colors.slice.saved;
}

/** The pale wash behind it: a row's fill and a status pill. */
export function stateTint(state: BudgetRowState): string {
  if (state === 'over') return theme.colors.expenseTint;
  return state === 'ahead' ? theme.colors.dueRow : theme.colors.incomeTint;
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
