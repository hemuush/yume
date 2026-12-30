import { addDaysToIsoDate, parseLocalIsoDate, toLocalIsoDate, wholeDaysBetween } from './date';
import { toMinor } from './money';

/**
 * A credit card's billing cycle as pure date maths: statement day and bill due day are days of the month.
 * A day past a short month's end (29-31) falls on that month's last day.
 */

/** The day `day` in the month of `year`/`month0`, clamped to that month's last day. */
function dayInMonth(year: number, month0: number, day: number): string {
  const last = new Date(year, month0 + 1, 0).getDate();
  return toLocalIsoDate(new Date(year, month0, Math.min(day, last)));
}

/** The most recent statement date on or before `today`. */
export function lastStatementDate(statementDay: number, today: string): string {
  const t = parseLocalIsoDate(today);
  const thisMonth = dayInMonth(t.getFullYear(), t.getMonth(), statementDay);
  return thisMonth <= today ? thisMonth : dayInMonth(t.getFullYear(), t.getMonth() - 1, statementDay);
}

/** The statement date after `statement` — the end of the cycle it opens. */
export function nextStatementDate(statementDay: number, statement: string): string {
  const s = parseLocalIsoDate(statement);
  return dayInMonth(s.getFullYear(), s.getMonth() + 1, statementDay);
}

/** When the bill for the statement on `statement` is due: the first due day after it. */
export function dueDateFor(dueDay: number, statement: string): string {
  const s = parseLocalIsoDate(statement);
  const sameMonth = dayInMonth(s.getFullYear(), s.getMonth(), dueDay);
  return sameMonth > statement ? sameMonth : dayInMonth(s.getFullYear(), s.getMonth() + 1, dueDay);
}

interface CardCycleInput {
  statementDay: number;
  dueDay: number;
  today: string;
  /** What the card owed at the end of the last statement day (positive = owed). */
  owedAtStatementMinor: number;
  /** Payments into the card since the statement (transfers in, refunds, anything that lowers what's owed). */
  paidSinceMinor: number;
  /** Spending on the card since the statement, up to today. */
  spentThisCycleMinor: number;
  /** The card's minimum due: a share of the statement in basis points, and the least it can be. Optional. */
  minDueBp?: number | null;
  minDueFloorMinor?: number | null;
}

/** What is still owed on a bill whose due day has gone by and whose next statement has come. */
export interface CarriedBill {
  /** When the oldest bill still unpaid was due. */
  dueDate: string;
  /** Part of `leftToPayMinor`: the new statement includes it. */
  leftToPayMinor: number;
}

export interface CardCycle {
  /** The first and last day of the cycle in progress. */
  cycleStart: string;
  cycleEnd: string;
  spentThisCycleMinor: number;
  statementDate: string;
  statementMinor: number;
  paidSinceMinor: number;
  dueDate: string;
  /** What's still owed on the last statement; 0 once it's paid off. */
  leftToPayMinor: number;
  /** Days until it's due: 0 on the day, negative once it's late. */
  daysUntilDue: number;
  /** The minimum the bank asks for, when the card has a minimum due set; null otherwise. */
  minimumMinor: number | null;
  /** What is still owed of that minimum after payments since the statement; null with no minimum. */
  leftMinimumMinor: number | null;
}

/**
 * The minimum due on a statement: its share, but at least the floor, and never more than the statement. Null
 * when the card has neither a share nor a floor, so no minimum is shown for it.
 */
export function minimumDue(
  statementMinor: number,
  minDueBp?: number | null,
  minDueFloorMinor?: number | null
): number | null {
  if (minDueBp == null && minDueFloorMinor == null) return null;
  const share = Math.round((statementMinor * (minDueBp ?? 0)) / 10000);
  return Math.min(statementMinor, Math.max(minDueFloorMinor ?? 0, share));
}

/**
 * A card's bills still to pay, each with its own due date: the one carried over from before the last statement, if any,
 * then what that statement added. `billKey` is stable for a list, and the first bill keeps the card's own.
 */
export function openCardBills<
  T extends { accountId: string; dueDate: string; leftToPayMinor: number; carried?: CarriedBill | null },
>(cards: readonly T[]): (T & { billKey: string })[] {
  return cards.flatMap((card) => {
    if (card.leftToPayMinor <= 0) return [];
    const billKey = `card-${card.accountId}`;
    if (!card.carried) return [{ ...card, billKey }];
    const added = card.leftToPayMinor - card.carried.leftToPayMinor;
    return [
      { ...card, ...card.carried, carried: null, billKey },
      ...(added > 0 ? [{ ...card, leftToPayMinor: added, carried: null, billKey: `${billKey}-next` }] : []),
    ];
  });
}

/** The dates a cycle needs, before any money is looked up. */
export function cycleDates(statementDay: number, dueDay: number, today: string) {
  const statementDate = lastStatementDate(statementDay, today);
  return {
    statementDate,
    cycleStart: addDaysToIsoDate(statementDate, 1),
    cycleEnd: nextStatementDate(statementDay, statementDate),
    dueDate: dueDateFor(dueDay, statementDate),
  };
}

export function buildCardCycle(input: CardCycleInput): CardCycle {
  const d = cycleDates(input.statementDay, input.dueDay, input.today);
  const statementMinor = Math.max(0, input.owedAtStatementMinor);
  const minimumMinor = minimumDue(statementMinor, input.minDueBp, input.minDueFloorMinor);
  return {
    ...d,
    spentThisCycleMinor: input.spentThisCycleMinor,
    statementMinor,
    paidSinceMinor: input.paidSinceMinor,
    leftToPayMinor: Math.max(0, statementMinor - input.paidSinceMinor),
    minimumMinor,
    leftMinimumMinor: minimumMinor == null ? null : Math.max(0, minimumMinor - input.paidSinceMinor),
    daysUntilDue: wholeDaysBetween(input.today, d.dueDate),
  };
}

/**
 * Reads the minimum-due fields from a form: a share of the statement in percent (0-100) and the least it can
 * be, either or both empty. Anything invalid returns the message to show under the form.
 */
export function parseMinDue(
  pctText: string,
  floorText: string
): { minDueBp: number | null; minDueFloorMinor: number | null } | { error: string } {
  const p = pctText.trim();
  const f = floorText.trim();
  let minDueBp: number | null = null;
  let minDueFloorMinor: number | null = null;
  if (p) {
    const pct = Number(p);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100)
      return { error: 'Minimum due is a share of the statement, from 0 to 100%' };
    minDueBp = Math.round(pct * 100);
  }
  if (f) {
    // toMinor is the one way a typed amount becomes money: it rounds like every other field and enforces the cap.
    const floor = toMinor(Number(f));
    if (!Number.isFinite(floor) || floor < 0) return { error: 'Enter the least the minimum due can be' };
    minDueFloorMinor = floor;
  }
  return { minDueBp, minDueFloorMinor };
}

/** Whether a day of the month is a valid statement or due day. */
export function isCycleDay(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 31;
}

/**
 * Reads the two day fields from a form: both empty (no bill tracking) or both whole days 1-31.
 * Anything else returns the message to show under the form.
 */
export function parseCycleDays(
  statementText: string,
  dueText: string
): { statementDay: number | null; dueDay: number | null } | { error: string } {
  const s = statementText.trim();
  const d = dueText.trim();
  if (!s && !d) return { statementDay: null, dueDay: null };
  if (!s || !d) return { error: 'Enter both the statement day and the bill due day, or leave both empty' };
  const statementDay = Number(s);
  const dueDay = Number(d);
  if (!isCycleDay(statementDay) || !isCycleDay(dueDay)) {
    return { error: 'Statement and due days are days of the month, from 1 to 31' };
  }
  return { statementDay, dueDay };
}
