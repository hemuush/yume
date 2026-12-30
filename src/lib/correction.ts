import type { Account } from '@/types';
import { isCard } from './cardOpening';
import { formatMaskableMoney } from './money';

/**
 * What "Set actual balance" has added to an account in all, in words, or undefined when nothing was corrected: without it
 * the balance is more or less than the entries add up to and nothing says why. A card's is what it owes.
 */
export function correctionText(account: Account, masked = false): string | undefined {
  const minor = account.correctedMinor ?? 0;
  if (!minor || account.investment) return undefined;
  const amount = formatMaskableMoney(Math.abs(minor), { currency: account.currency, masked, exact: true });
  // Which way it went would say something about a hidden balance.
  if (masked) return `Corrected by ${amount}`;
  return isCard(account.type)
    ? `Corrected: ${amount} ${minor < 0 ? 'more' : 'less'} owed`
    : `Corrected by ${minor < 0 ? '−' : '+'}${amount}`;
}
