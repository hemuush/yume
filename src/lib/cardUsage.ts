import { theme } from '@/constants/theme';
import type { Account } from '@/types';

/** Past this share of the limit a card is flagged: a common guide for keeping a credit score healthy. */
export const HIGH_USE_PCT = 30;

interface CardUsage {
  limitMinor: number;
  /** What the card owes now, billed or not: a card's balance is what is in it, so negative while owed. */
  usedMinor: number;
  /** What is left to spend; negative once over the limit. */
  availableMinor: number;
  /** Share of the limit used, 0 or more (over 100 when past the limit). */
  pct: number;
  high: boolean;
}

/** How much of a credit card's limit is used, or null when it is not a card or has no limit set. */
export function cardUsage(
  account: Pick<Account, 'type' | 'creditLimitMinor' | 'currentBalanceMinor'>
): CardUsage | null {
  const limit = account.creditLimitMinor;
  if (account.type !== 'credit_card' || limit == null || limit <= 0) return null;
  const used = Math.max(0, -account.currentBalanceMinor);
  const pct = (used / limit) * 100;
  return {
    limitMinor: limit,
    usedMinor: used,
    availableMinor: limit - used,
    pct,
    high: pct > HIGH_USE_PCT,
  };
}

/**
 * The usage bar's colour, the same wherever a card is drawn and as a budget's: the one blue until the limit is passed, then
 * red. That a share is high is said in words (`usageInk`).
 */
export function cardUsageColor(usage: Pick<CardUsage, 'availableMinor'>): string {
  return usage.availableMinor < 0 ? theme.colors.expenseText : theme.colors.data;
}

/** The colour of the words that say the share: amber once it is high, red over the limit, else the words' own. */
export function usageInk(usage: Pick<CardUsage, 'availableMinor' | 'high'>): string | undefined {
  if (usage.availableMinor < 0) return theme.colors.expenseText;
  return usage.high ? theme.colors.warnInk : undefined;
}
