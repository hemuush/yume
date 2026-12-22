import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';

/** A report figure in whole units, as every total on the screen reads. */
export const reportMoney = (minor: number) => formatMoneyDisplay(roundedMinor(minor));
