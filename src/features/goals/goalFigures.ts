import type { GoalFlow } from '@/db/goalHistory';
import { GOAL_FLOW_MONTHS } from '@/db/goalHistory';
import { addMonthsToIsoDate, parseLocalIsoDate } from '@/lib/date';
import type { SavingsGoal } from '@/types';
import { createdLocalDate, type PlanGoal } from './goalPlan';

type Flow = Pick<GoalFlow, 'monthMinor' | 'recentMinor'>;
const NO_FLOW: Flow = { monthMinor: 0, recentMinor: 0 };

/** The month a goal is reached at some amount a month. */
export interface GoalLanding {
  /** The first of that month. */
  month: string;
  /** Whole months after its date (before it when negative). Null for a goal with no date, or one already past it. */
  lateMonths: number | null;
}

export interface GoalFigures {
  leftMinor: number;
  done: boolean;
  /** Its date has passed and it is not reached. */
  overdue: boolean;
  /** This month's part of what is left, set on the 1st: adding money moves `toAddMinor`, not this. 0 with no date. */
  shareMinor: number;
  /** What of that part is still to come. */
  toAddMinor: number;
  /** The usual month, from what went in lately. 0 when nothing did. */
  usualMinor: number;
  /** Where the usual month leads. Null when nothing went in lately, or the goal is reached. */
  landing: GoalLanding | null;
  /** Late by its usual month, or past its date. */
  late: boolean;
}

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
const wholeRupee = (minor: number) => Math.ceil(minor / 100) * 100;

/** How many months `recentMinor` covers: up to three, fewer for a newer goal, never less than one. */
function monthsCovered(createdAt: string, today: string): number {
  const age = parseLocalIsoDate(today).getTime() - parseLocalIsoDate(createdLocalDate(createdAt)).getTime();
  const months = Math.ceil(age / 86_400_000 / 30.44);
  return Number.isFinite(months) ? Math.min(GOAL_FLOW_MONTHS, Math.max(1, months)) : GOAL_FLOW_MONTHS;
}

/** When a goal is reached at `perMonthMinor`, counting what this month already got toward this month's part. */
export function goalLanding(
  goal: PlanGoal,
  perMonthMinor: number,
  monthMinor: number,
  today: string
): GoalLanding | null {
  const left = goal.targetAmountMinor - goal.currentAmountMinor;
  if (left <= 0 || perMonthMinor <= 0) return null;
  const stillThisMonth = Math.min(perMonthMinor, Math.max(0, perMonthMinor - monthMinor));
  const months = Math.max(0, Math.ceil((left - stillThisMonth) / perMonthMinor));
  // Past a century there is no month worth naming.
  if (months > 1200) return null;
  const month = addMonthsToIsoDate(`${today.slice(0, 7)}-01`, months);
  const dated = goal.targetDate && goal.targetDate >= today;
  return { month, lateMonths: dated ? monthIndex(month) - monthIndex(goal.targetDate!) : null };
}

/** Everything a goal's tile and sheet say about it, from the goal, what went into it lately and today. */
export function goalFigures(goal: PlanGoal, flow: Flow | undefined, today: string): GoalFigures {
  const { monthMinor, recentMinor } = flow ?? NO_FLOW;
  const leftMinor = Math.max(0, goal.targetAmountMinor - goal.currentAmountMinor);
  const done = leftMinor === 0;
  const overdue = !done && !!goal.targetDate && goal.targetDate < today;
  let shareMinor = 0;
  if (!done && !overdue && goal.targetDate) {
    // The month of the date counts too, unless the date is its 1st.
    const months =
      monthIndex(goal.targetDate) - monthIndex(today) + (goal.targetDate.endsWith('-01') ? 0 : 1);
    shareMinor = wholeRupee(Math.max(0, leftMinor + monthMinor) / Math.max(1, months));
  }
  const toAddMinor = Math.min(leftMinor, Math.max(0, shareMinor - Math.max(0, monthMinor)));
  const usualMinor = Math.max(0, Math.round(recentMinor / monthsCovered(goal.createdAt, today)));
  const landing = done ? null : goalLanding(goal, usualMinor, monthMinor, today);
  return {
    leftMinor,
    done,
    overdue,
    shareMinor,
    toAddMinor,
    usualMinor,
    landing,
    late: overdue || (landing?.lateMonths ?? 0) > 0,
  };
}

/** "5 months late", "2 months early", "on time"; empty for a goal with no date to compare with. */
export function lateText(landing: GoalLanding | null): string {
  const late = landing?.lateMonths;
  if (late == null) return '';
  if (late === 0) return 'on time';
  const months = Math.abs(late) === 1 ? '1 month' : `${Math.abs(late)} months`;
  return `${months} ${late > 0 ? 'late' : 'early'}`;
}

/** The card on top of Goals. */
export interface GoalsTotals {
  goalCount: number;
  savedMinor: number;
  targetMinor: number;
  /** This month's part of every dated goal, and what of it is still to come. */
  shareMinor: number;
  toAddMinor: number;
  lateCount: number;
}

interface GoalBoard {
  /** Money is still due this month, or the date has passed: drawn larger, first. */
  needs: SavingsGoal[];
  rest: SavingsGoal[];
  reached: SavingsGoal[];
  totals: GoalsTotals;
}

/** The active goals as the screen shows them, each group by date with the undated ones last. */
export function goalBoard(
  goals: readonly SavingsGoal[],
  flows: ReadonlyMap<string, Flow>,
  today: string
): GoalBoard {
  const board: GoalBoard = {
    needs: [],
    rest: [],
    reached: [],
    totals: {
      goalCount: goals.length,
      savedMinor: 0,
      targetMinor: 0,
      shareMinor: 0,
      toAddMinor: 0,
      lateCount: 0,
    },
  };
  for (const goal of goals) {
    const f = goalFigures(goal, flows.get(goal.id), today);
    board.totals.savedMinor += Math.min(goal.currentAmountMinor, goal.targetAmountMinor);
    board.totals.targetMinor += goal.targetAmountMinor;
    board.totals.shareMinor += f.shareMinor;
    board.totals.toAddMinor += f.toAddMinor;
    if (f.late) board.totals.lateCount++;
    (f.done ? board.reached : f.overdue || f.toAddMinor > 0 ? board.needs : board.rest).push(goal);
  }
  const byDate = (a: SavingsGoal, b: SavingsGoal) =>
    (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999');
  board.needs.sort(byDate);
  board.rest.sort(byDate);
  return board;
}

/** An account holding less than its goals and wishes keep in it. */
export interface ShortAccount {
  id: string;
  name: string;
  shortMinor: number;
}

export function shortAccounts(
  accounts: readonly { id: string; name: string; currentBalanceMinor: number; archived: boolean }[],
  allocations: ReadonlyMap<string, { reservedMinor: number }>
): ShortAccount[] {
  return accounts.flatMap((a) => {
    const shortMinor = (allocations.get(a.id)?.reservedMinor ?? 0) - Math.max(0, a.currentBalanceMinor);
    return !a.archived && shortMinor > 0 && allocations.has(a.id)
      ? [{ id: a.id, name: a.name, shortMinor }]
      : [];
  });
}
