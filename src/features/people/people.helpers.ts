import { parseLocalIsoDate } from '@/lib/date';
import { roundedMinor } from '@/lib/round';
import { theme } from '@/constants/theme';
import type { Category } from '@/types';

/**
 * The category money given to (1) or received from (−1) a friend is filed under: the built-in Friends & Family, else
 * a same-named one, else the named catch-all. Never just any category of that kind: that would misfile it.
 */
export function friendCategory(categories: Category[], sign: 1 | -1): Category | undefined {
  const [kind, fallback] =
    sign === 1 ? (['expense', 'Miscellaneous'] as const) : (['income', 'Other Income'] as const);
  return (
    // The built-in one first: a user's own category with the same name must not capture friend entries.
    categories.find((c) => c.kind === kind && c.isSystem && c.name === 'Friends & Family') ??
    categories.find((c) => c.kind === kind && c.name === 'Friends & Family') ??
    categories.find((c) => c.kind === kind && c.name === fallback)
  );
}

/**
 * A balance that rounds to exactly 0 reads as settled, not a small open debt, so status is always decided
 * on the whole-rupee figure the row shows.
 */
type PersonStatus = 'owed' | 'owe' | 'settled';

export function personStatus(dispBalanceMinor: number): PersonStatus {
  if (dispBalanceMinor === 0) return 'settled';
  return dispBalanceMinor > 0 ? 'owed' : 'owe';
}

/**
 * The screen's two totals (and the Plan tile's line): sums of each person's balance rounded to a whole
 * rupee, matching the list below. A positive balance means they owe you.
 */
export function peopleTotals(people: { balanceMinor: number }[]): {
  owedToYouMinor: number;
  youOweMinor: number;
} {
  let owedToYouMinor = 0;
  let youOweMinor = 0;
  for (const p of people) {
    const disp = roundedMinor(p.balanceMinor);
    if (disp > 0) owedToYouMinor += disp;
    else youOweMinor -= disp;
  }
  return { owedToYouMinor, youOweMinor };
}

const DAY_MS = 86_400_000;
/** Beyond this, "Nd ago" turns into weeks. */
const DAYS_BEFORE_WEEKS = 14;

/** Compact "last activity" beside a person's balance: Today, Yesterday, 5d ago, 3w ago. */
export function lastActivityShort(dateStr: string | null, now: Date = new Date()): string {
  if (!dateStr) return 'No activity';
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - parseLocalIsoDate(dateStr).getTime()) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < DAYS_BEFORE_WEEKS) return `${days}d ago`;
  return `${Math.round(days / 7)}w ago`;
}

interface PeopleGroups<T extends { balanceMinor: number }> {
  /** People who owe you, the biggest balance first. */
  owed: T[];
  /** People you owe, the biggest balance first. */
  owe: T[];
  /** People at exactly zero (on the whole-rupee figure), in the order given. */
  settled: T[];
  owedToYouMinor: number;
  youOweMinor: number;
  /** Positive when you are owed more than you owe. */
  netMinor: number;
}

/** Splits the list by who owes whom, on the same whole-rupee figures the rows show. */
export function groupPeople<T extends { balanceMinor: number }>(people: T[]): PeopleGroups<T> {
  const owed: T[] = [];
  const owe: T[] = [];
  const settled: T[] = [];
  for (const p of people) {
    const status = personStatus(roundedMinor(p.balanceMinor));
    (status === 'owed' ? owed : status === 'owe' ? owe : settled).push(p);
  }
  owed.sort((a, b) => b.balanceMinor - a.balanceMinor);
  owe.sort((a, b) => a.balanceMinor - b.balanceMinor);
  const { owedToYouMinor, youOweMinor } = peopleTotals(people);
  return { owed, owe, settled, owedToYouMinor, youOweMinor, netMinor: owedToYouMinor - youOweMinor };
}

/**
 * The totals and net line only earn their place with two or more open people; with one, the tile already says it all.
 */
export function showPeopleSummary(openCount: number): boolean {
  return openCount >= 2;
}

/** First two letters for one name; first and last initials for a multi-part name. */
export function personInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (
    parts.length > 1
      ? Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]
      : Array.from(parts[0]).slice(0, 2).join('')
  ).toUpperCase();
}

/** The line under a name: when this balance last moved. */
export function lastEntryLine(dateStr: string | null, now: Date = new Date()): string {
  if (!dateStr) return 'No entries yet';
  const when = lastActivityShort(dateStr, now);
  return `Last entry ${when === 'Today' || when === 'Yesterday' ? when.toLowerCase() : when}`;
}

/** A person’s own avatar colour, the same every time for the same id. */
export function personHue(id: string): string {
  const hues = [
    theme.colors.home.selected,
    theme.colors.idGold,
    theme.colors.idTeal,
    theme.colors.idCoral,
    theme.colors.idSage,
  ];
  let sum = 0;
  for (const ch of id) sum += ch.charCodeAt(0);
  return hues[sum % hues.length];
}
