/**
 * How the month card splits income into spent/savings/free (+ a bills slice); sums to 1 (less with money set aside), or all 0 with no income.
 * Overspent: all spent. Savings caps at what's left (free 0). Money out of savings counts 0, falls into free.
 */
export interface HeroSlices {
  spent: number;
  saved: number;
  free: number;
  /** Still to pay this month; only present when something is due. */
  due?: number;
  /** Spent beyond income, in minor units; 0 unless overspent. */
  overMinor: number;
  hasIncome: boolean;
}

export function heroSlices(
  incomeMinor: number,
  spentMinor: number,
  savingsMinor: number,
  dueMinor = 0,
  /** Money spoken for but still in the account: it leaves less free, and is no slice of its own. */
  setAsideMinor = 0
): HeroSlices {
  if (!(incomeMinor > 0)) return { spent: 0, saved: 0, free: 0, overMinor: 0, hasIncome: false };
  const spent = Math.max(0, spentMinor);
  if (spent >= incomeMinor) {
    return { spent: 1, saved: 0, free: 0, overMinor: spent - incomeMinor, hasIncome: true };
  }
  const room = incomeMinor - spent;
  const saved = Math.min(Math.max(0, savingsMinor), room);
  const due = Math.min(Math.max(0, dueMinor), room - saved);
  return {
    spent: spent / incomeMinor,
    saved: saved / incomeMinor,
    free: Math.max(0, room - saved - due - setAsideMinor) / incomeMinor,
    ...(due > 0 ? { due: due / incomeMinor } : {}),
    overMinor: 0,
    hasIncome: true,
  };
}

/** What is left once money spoken for (goals, SIPs still to come) is off; see db/reports getSetAside. */
export interface AfterSetAside {
  surplusMinor: number;
  /** The part of it that comes from money you had before Yume, so the month is not charged for it. */
  olderMinor: number;
}

/** This month's bills and savings, which are paid for from the month's own money before older money is. */
export interface MonthSoFar {
  /** Bills still to pay this month. */
  dueMinor?: number;
  /** Already moved into savings this month. */
  savedMinor?: number;
  /** How much of that came from older money; `surplusMinor` counts it. */
  olderUsedMinor?: number;
}

/**
 * Takes money spoken for off what is free. Like savings already moved, it can use up no more than the month has while
 * there is older money (`olderLeftMinor`) to cover the rest. The bills still due are the month's to pay first, so
 * recording one changes nothing about what is left after bills.
 */
export function takeSetAside(
  surplusMinor: number,
  setAsideMinor: number,
  olderLeftMinor: number,
  { dueMinor = 0, savedMinor = 0, olderUsedMinor = 0 }: MonthSoFar = {}
): AfterSetAside {
  if (dueMinor <= 0 && setAsideMinor <= 0) return { surplusMinor, olderMinor: 0 };
  const saved = Math.max(0, savedMinor);
  const used = Math.max(0, olderUsedMinor);
  const own = surplusMinor + saved - used - dueMinor;
  const covered = Math.min(
    saved + setAsideMinor - Math.max(0, own),
    olderLeftMinor + used + Math.min(0, own)
  );
  // Below what savings used so far when the bills will need some of the older money themselves.
  const olderMinor = Math.max(0, covered) - used;
  return { surplusMinor: surplusMinor - setAsideMinor + olderMinor, olderMinor };
}

/** The balance uses signed carry and withdrawals, while the allocation bar compares spending with income. */
export function monthBalance(
  surplusMinor: number,
  billsMinor: number,
  slices: HeroSlices,
  hasSetAside = false
) {
  // With money set aside, the shortfall is not all overspending.
  const over = slices.overMinor > 0 && surplusMinor < 0 && !hasSetAside;
  const hasDue = slices.hasIncome && billsMinor > 0;
  const freeMinor = surplusMinor - (hasDue ? billsMinor : 0);
  // With no income there is no figure to lead with, so the label must not promise one.
  const label = !slices.hasIncome
    ? 'No income'
    : hasDue
      ? freeMinor < 0
        ? 'Short for bills'
        : 'Left after bills'
      : over
        ? 'Overspent by'
        : freeMinor < 0
          ? 'Short by'
          : 'Left to spend';
  return { over, hasDue, freeMinor, label };
}

/** The same split with the savings share left out, for when amounts are hidden; the others keep their real shares. */
export function withoutSavings(s: HeroSlices): HeroSlices {
  return { ...s, saved: 0 };
}
