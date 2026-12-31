import { theme } from '@/constants/theme';
import { shade } from '@/lib/color';
import type { Loan } from '@/types';

// A loan's colour only says which one it is; the numbers carry the meaning.
const borrowedHues = (): string[] => [
  theme.colors.idGold,
  theme.colors.idCoral,
  theme.colors.primary,
  theme.colors.idTeal,
  theme.colors.idSage,
];

/**
 * Each loan's identity colour, by its place among the borrowed loans (so a
 * loan keeps its colour when another one closes). Money lent is always mint.
 */
export function loanHues(loans: Loan[]): Record<string, string> {
  const palette = borrowedHues();
  const hues: Record<string, string> = {};
  let borrowedIndex = 0;
  for (const loan of loans) {
    if (loan.direction === 'lent') {
      hues[loan.id] = theme.colors.secondary;
    } else {
      hues[loan.id] = palette[borrowedIndex % palette.length];
      borrowedIndex += 1;
    }
  }
  return hues;
}

/** A home or car icon when the tracked asset says so, else a bank (borrowed) or hand (lent). */
export function loanIcon(loan: Pick<Loan, 'direction' | 'assetLabel'>): string {
  const asset = loan.assetLabel?.toLowerCase() ?? '';
  if (/home|house|flat|apartment|property/.test(asset)) return 'home-outline';
  if (/car|bike|vehicle|scooter/.test(asset)) return 'car-outline';
  return loan.direction === 'borrowed' ? 'bank-outline' : 'hand-coin-outline';
}

/** The loan's icon colour as a thin line on the page. */
export function loanGlyph(hue: string): string {
  return shade(hue, 30, 10);
}
