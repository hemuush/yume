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
