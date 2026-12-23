import { compactMoney } from '@/lib/compactMoney';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';

/** A report figure in whole units, as every total on the screen reads. */
export const reportMoney = (minor: number) => formatMoneyDisplay(roundedMinor(minor));

/** How wide a bold figure runs, as a share of its text size. */
const figureWidth = (text: string) => [...text].reduce((em, c) => em + (/[,.\s]/.test(c) ? 0.31 : 0.62), 0);

/** The figure in full where it fits in `room` on one line, else short ("₹13.4L"): an amount is never cut. */
export function tileAmount(minor: number, room: number, fontSize: number): string {
  const full = reportMoney(minor);
  return figureWidth(full) * fontSize <= room ? full : compactMoney(minor);
}
