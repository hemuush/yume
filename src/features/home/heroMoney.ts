import { heroSlices, monthBalance, withoutSavings } from './heroSlices';

/** The figures a period's money is worked out from: what the top of Home and its Today tile both start with. */
export interface HeroMoneyInput {
  incomeMinor: number;
  spentMinor: number;
  savingsMinor: number;
  surplusMinor: number;
  carryMinor: number;
  goalsMinor?: number;
  comingMinor?: number;
  dueMinor: number | null;
}

/** The slices of the period's money and what is left of it, said the same way wherever Home shows it. */
export function heroMoney(input: HeroMoneyInput, hideAmounts: boolean) {
  // Carry-over joins the pool like income; a carried shortfall only lowers the headline. With "hide savings"
  // on, nothing may reveal savings.
  // With nothing else to spend from, money taken out of savings is what there is.
  const poolMinor = input.incomeMinor + Math.max(0, input.carryMinor) || Math.max(0, -input.savingsMinor);
  const billsMinor = input.dueMinor ?? 0;
  const full = heroSlices(poolMinor, input.spentMinor, input.savingsMinor, billsMinor);
  const slices = hideAmounts ? withoutSavings(full) : full;
  const balance = monthBalance(
    input.surplusMinor,
    billsMinor,
    slices,
    (input.goalsMinor ?? 0) + (input.comingMinor ?? 0) > 0
  );
  return { billsMinor, slices, ...balance };
}

/**
 * The top of Home's headline: what is left, or with no income what has gone out. `minor` is null when nothing has come
 * in or gone out. Said the same way by the large figure and by the folded header.
 */
export function heroHeadline(input: HeroMoneyInput, hideAmounts: boolean, soFar: boolean) {
  const money = heroMoney(input, hideAmounts);
  const spentOnly = !money.slices.hasIncome && input.spentMinor > 0;
  const shown = money.slices.hasIncome || spentOnly;
  return {
    ...money,
    spentOnly,
    minor: shown ? (spentOnly ? input.spentMinor : Math.abs(money.freeMinor)) : null,
    negative: money.slices.hasIncome && money.freeMinor < 0,
    figureLabel: spentOnly ? (soFar ? 'Spent so far' : 'Spent') : money.label,
  };
}
