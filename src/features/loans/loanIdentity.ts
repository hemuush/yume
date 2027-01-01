import type { Loan } from '@/types';

/** A home or car icon when the tracked asset says so, else a bank (borrowed) or hand (lent). */
export function loanIcon(loan: Pick<Loan, 'direction' | 'assetLabel'>): string {
  const asset = loan.assetLabel?.toLowerCase() ?? '';
  if (/home|house|flat|apartment|property/.test(asset)) return 'home-outline';
  if (/car|bike|vehicle|scooter/.test(asset)) return 'car-outline';
  return loan.direction === 'borrowed' ? 'bank-outline' : 'hand-coin-outline';
}
