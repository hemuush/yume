import type { TrackedBalanceParts } from '@/db/reports';
import { roundedMinor } from '@/lib/round';

interface TrackedSumLines {
  totalMinor: number;
  accountsMinor: number;
  loansMinor: number;
  peopleMinor: number;
}

/**
 * Tracked balance as Profile shows it: whole-rupee lines whose total adds up on screen. Accounts is
 * `accountsShownMinor` (sum of shown rows); loans/people round once; total sums the shown lines.
 */
export function trackedSumLines(parts: TrackedBalanceParts, accountsShownMinor: number): TrackedSumLines {
  const loansMinor = roundedMinor(parts.loansMinor);
  const peopleMinor = roundedMinor(parts.peopleMinor);
  return {
    totalMinor: accountsShownMinor + loansMinor + peopleMinor,
    accountsMinor: accountsShownMinor,
    loansMinor,
    peopleMinor,
  };
}

interface AccountGroup<T> {
  type: string;
  accounts: T[];
}

const GROUP_ORDER = ['bank', 'cash', 'wallet', 'credit_card', 'savings'];

/** Accounts grouped by type (bank, cash, wallet, credit card, savings), in that fixed order, savings last. */
export function groupAccountsByType<T extends { type: string }>(accounts: T[]): AccountGroup<T>[] {
  const types = [...new Set(accounts.map((a) => a.type))].sort((a, b) => rank(a) - rank(b));
  return types.map((type) => ({ type, accounts: accounts.filter((a) => a.type === type) }));
}

function rank(type: string): number {
  const i = GROUP_ORDER.indexOf(type);
  return i === -1 ? GROUP_ORDER.length : i;
}
