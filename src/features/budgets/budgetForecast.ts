import type { BudgetProgress } from '@/db/budgets';
import { addDaysToIsoDate } from '@/lib/date';
import { PACE_MIN_DAY } from '@/lib/pace';
import { nonOverlappingBudgets } from '@/lib/budgetScope';
import { monthDayInfo } from './monthDayInfo';

/** Running out by less than this share of the limit is too close to call, so nothing is said. */
const SLACK = 0.05;

export type BudgetState = 'over' | 'low' | 'ok' | 'paid';

export interface BudgetForecast {
  /** Over its limit, likely to run out before the month does, fine, or a bill that is already paid. */
  state: BudgetState;
  /** Share of the limit still there, 0-1: how full its tile is. */
  level: number;
  /** The last day the money covers at this month's pace; null when it lasts, or there is too little to go on. */
  lastsUntil: string | null;
  /** Low, with less than a day's spending left. */
  nearlyOut: boolean;
  /** What can be spent each day after today and still end on the limit; null with nothing left or no days. */
  perDayMinor: number | null;
  /** Where spending ends the month at this pace. */
  endMinor: number;
}

/**
 * How one budget is doing, as of `today`. The pace is everyday spending per day so far, carried over the days left;
 * one-off entries count as spent but not towards the pace. No forecast before the 5th (see PACE_MIN_DAY).
 */
export function budgetForecast(b: BudgetProgress, today: string): BudgetForecast {
  const { day, daysLeft } = monthDayInfo(today);
  const left = b.remainingMinor;
  const limit = b.effectiveLimitMinor;
  const level = limit > 0 ? Math.max(0, Math.min(1, left / limit)) : 0;
  const perDayMinor = left > 0 && daysLeft > 0 ? Math.floor(left / daysLeft) : null;
  const base = { level, perDayMinor, lastsUntil: null, nearlyOut: false, endMinor: b.spentMinor };
  if (b.budget.periodMonth !== today.slice(0, 7)) return { ...base, state: b.overBudget ? 'over' : 'ok' };
  const rate = day >= PACE_MIN_DAY ? (b.everydaySpentMinor ?? b.spentMinor) / day : 0;
  const endMinor = Math.round(b.spentMinor + rate * daysLeft);
  if (b.overBudget) return { ...base, endMinor, state: 'over' };
  if (b.paidOn) return { ...base, state: 'paid' };
  if (left <= 0) return { ...base, endMinor, state: 'low' };
  if (endMinor - limit <= limit * SLACK) return { ...base, endMinor, state: 'ok' };
  const days = Math.floor(left / rate);
  return {
    ...base,
    endMinor,
    state: 'low',
    lastsUntil: days >= 1 ? addDaysToIsoDate(today, days) : null,
    nearlyOut: days < 1,
  };
}

export interface ForecastBudget {
  progress: BudgetProgress;
  forecast: BudgetForecast;
}

export interface BudgetBoard {
  /** Over its limit or running low, the most pressing first. */
  watch: ForecastBudget[];
  /** The rest, the largest limit first. */
  ok: ForecastBudget[];
  /** Bills already paid in full. */
  paid: ForecastBudget[];
  /** What the budgets still hold; an overspent one counts as nothing left, not as less for the others. */
  leftMinor: number;
  /** What was spent and what the limits come to, a subcategory inside a budgeted parent counted once. */
  spentMinor: number;
  limitMinor: number;
  /** By how much the overspent ones are over, together. */
  overMinor: number;
  perDayMinor: number | null;
  /** What was left at the start of the month and at the end of each day up to today; paid bills are left out. */
  trend: number[];
  daysInMonth: number;
  daysLeft: number;
  overCount: number;
  lowCount: number;
  /** Too early in the month to say how it is going. */
  early: boolean;
  /** A subcategory's budget sits inside its parent's, so the total counts it once. */
  nestedCount: number;
}

/** What `budgets` held together before the month began and at the end of each of its days up to `today`. */
export function leftByDay(budgets: BudgetProgress[], today: string, day: number): number[] {
  const trend = new Array<number>(day + 1).fill(0);
  for (const b of budgets) {
    const spent = new Array<number>(day + 1).fill(0);
    // An entry dated ahead already counts as spent, so it counts today.
    for (const { date, amount } of b.spentByDay ?? [])
      spent[date > today ? day : Number(date.slice(8, 10))] += amount;
    let total = 0;
    for (let d = 0; d <= day; d++) {
      total += spent[d];
      trend[d] += Math.max(0, b.effectiveLimitMinor - Math.max(0, total));
    }
  }
  return trend;
}

/** Everything the Budgets page leads with, as of `today`. */
export function budgetBoard(budgets: BudgetProgress[], today: string): BudgetBoard {
  const { day, daysLeft, daysInMonth } = monthDayInfo(today);
  const all = budgets.map((progress) => ({ progress, forecast: budgetForecast(progress, today) }));
  const of = (state: BudgetState) => all.filter((b) => b.forecast.state === state);
  const over = of('over').sort((a, b) => a.progress.remainingMinor - b.progress.remainingMinor);
  // Used up first, then by the day it runs out.
  const low = of('low').sort((a, b) =>
    (a.forecast.lastsUntil ?? '').localeCompare(b.forecast.lastsUntil ?? '')
  );
  const ok = of('ok').sort((a, b) => b.progress.effectiveLimitMinor - a.progress.effectiveLimitMinor);
  const counted = nonOverlappingBudgets(budgets);
  const leftMinor = counted.reduce((sum, b) => sum + Math.max(0, b.remainingMinor), 0);
  return {
    watch: [...over, ...low],
    ok,
    paid: of('paid'),
    leftMinor,
    spentMinor: counted.reduce((sum, b) => sum + b.spentMinor, 0),
    limitMinor: counted.reduce((sum, b) => sum + b.effectiveLimitMinor, 0),
    overMinor: counted.reduce((sum, b) => sum + Math.max(0, -b.remainingMinor), 0),
    perDayMinor: leftMinor > 0 && daysLeft > 0 ? Math.floor(leftMinor / daysLeft) : null,
    trend: leftByDay(
      counted.filter((b) => !b.paidOn),
      today,
      day
    ),
    daysInMonth,
    daysLeft,
    overCount: over.length,
    lowCount: low.length,
    early: day < PACE_MIN_DAY,
    nestedCount: budgets.length - counted.length,
  };
}

/** A round step for an amount: two leading figures (₹1,400 moves by ₹100, ₹61,500 by ₹1,000), never under one unit. */
export function moneyStep(minor: number): number {
  const major = Math.max(1, Math.abs(minor) / 100);
  return Math.max(1, 10 ** (Math.floor(Math.log10(major)) - 1)) * 100;
}

/** What a budget needs to reach the end of the month: what it is over by, or will be short at this pace. */
export function needMinor({ progress, forecast }: ForecastBudget): number {
  const short =
    progress.remainingMinor < 0 ? -progress.remainingMinor : forecast.endMinor - progress.effectiveLimitMinor;
  const step = moneyStep(short);
  return Math.max(step, Math.ceil(short / step) * step);
}

export interface Giver extends ForecastBudget {
  /** The most it can hand over: what it has left, and never its whole limit. */
  maxMinor: number;
}

/**
 * The budgets that can cover `to`: on track, with something to spare after their own month, the most to spare first.
 * A subcategory inside a budgeted parent neither gives nor takes: moving its limit would change the month's total.
 */
export function giversFor(to: BudgetProgress, budgets: BudgetProgress[], today: string): Giver[] {
  const free = nonOverlappingBudgets(budgets);
  if (!free.some((b) => b.budget.id === to.budget.id)) return [];
  const spare = (g: ForecastBudget) => g.progress.effectiveLimitMinor - g.forecast.endMinor;
  return free
    .filter((b) => b.budget.id !== to.budget.id && b.budget.periodMonth === to.budget.periodMonth)
    .map((progress) => ({ progress, forecast: budgetForecast(progress, today) }))
    .filter((g) => g.forecast.state === 'ok')
    .map((g) => {
      const most = Math.min(g.progress.remainingMinor, g.progress.budget.limitAmountMinor - 100);
      return { ...g, maxMinor: Math.floor(most / 100) * 100 };
    })
    .filter((g) => g.maxMinor >= 100 && spare(g) >= moneyStep(g.progress.effectiveLimitMinor) / 10)
    .sort((a, b) => spare(b) - spare(a));
}

/** The rows of a block of tiles: `columns` to a row, never one alone at the end where two rows can share. */
export function tileRows<T>(items: readonly T[], columns: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length;) {
    const left = items.length - i;
    const take = columns > 2 && left === columns + 1 ? columns - 1 : Math.min(columns, left);
    rows.push(items.slice(i, i + take));
    i += take;
  }
  return rows;
}
