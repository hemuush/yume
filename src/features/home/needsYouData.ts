import { loadShortfalls } from '@/features/plan/loadShortfalls';
import type { FundingInputs, AccountShortfall } from '@/features/plan/accountShortfalls';
import { listUnpaidEmis } from '@/db/loans';
import { listBudgetsForMonth, periodMonthOf } from '@/db/budgets';
import { countTransactions, listAccounts, listCategories } from '@/db/ledger';
import { listRecurringRules } from '@/db/recurring';
import { getPeriodComparison, findTopGrowingCategory } from '@/db/reports';
import { getTidyUpReport, tidyUpCount } from '@/db/tidyUp';
import { findMonthlyPatterns } from '@/db/subscriptions';
import {
  getLocalBackupFolderUri,
  getLastLocalBackupResult,
  getBackupNudgeSnoozedUntil,
  getLastOffPhoneCopyAt,
  setBackupNudgeSnoozedUntil,
  getNeedsYouDismissed,
  setNeedsYouDismissed,
  getHiddenSubscriptionSuggestions,
  hideSubscriptionSuggestion,
  unhideSubscriptionSuggestion,
  getCachedHideSensitiveAmounts,
} from '@/db/settings';
import { savingsAccountIdsOf } from '@/lib/account';
import { categorySentence, parentNameOf } from '@/lib/categoryLabel';
import { investRole, investRuleTitle, investmentIdsOf } from '@/lib/investment';
import { isSavingsEntry, privateComparison } from '@/lib/privateSummary';
import { runDates } from '@/lib/recurrence';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { EMI_DAYS_AHEAD, buildNeedsYouItems, splitDismissed, NeedsYouInput, NeedsYouItem } from './needsYou';
import { listCardCycles } from '@/db/cardCycles';

/** How long "Later" hides the no-backup reminder. */
const BACKUP_SNOOZE_DAYS = 30;
/** Keys of items that Hide amounts can leave out of the list. */
const HIDDEN_WITH_AMOUNTS = ['shortfall-', 'budget-', 'grow-', 'record-'];

/** "Confirm first" entries that have come due, each with all its unanswered runs. */
async function listToRecord(
  today: string,
  hideSensitive: boolean
): Promise<NonNullable<NeedsYouInput['toRecord']>> {
  const due = (await listRecurringRules()).filter(
    (r) => r.active && (r.postingMode === 'confirm' || r.handEntered || r.held) && r.nextRunDate <= today
  );
  if (due.length === 0) return [];
  const [accounts, categories] = await Promise.all([listAccounts(true), listCategories(true)]);
  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const savingsIds = savingsAccountIdsOf(accounts);
  const investIds = investmentIdsOf(accounts);
  const nameOf = (id: string | null) => (id ? accountsById.get(id)?.name : undefined) ?? '—';
  return due
    .filter((r) => !hideSensitive || !isSavingsEntry(r, categoriesById, savingsIds))
    .flatMap((r) => {
      const runs = runDates({ ...r, endDate: r.endDate ?? null }, today);
      if (runs.length === 0) return [];
      const role = investRole(r, investIds);
      const category = r.categoryId ? categoriesById.get(r.categoryId) : undefined;
      return [
        {
          ruleId: r.id,
          title: role
            ? investRuleTitle(role, nameOf(r.accountId), nameOf(r.toAccountId))
            : r.type === 'transfer'
              ? `${nameOf(r.accountId)} → ${nameOf(r.toAccountId)}`
              : r.note ||
                (category
                  ? categorySentence(category.name, parentNameOf(category.id, categoriesById))
                  : 'Scheduled'),
          // A one-off amount is for the first of them alone.
          amountMinor: (r.nextAmountMinor ?? r.amountMinor) + r.amountMinor * (runs.length - 1),
          currency: accountsById.get(r.accountId)?.currency,
          count: runs.length,
          ...(r.handEntered ? { handEntered: true } : {}),
          firstDate: runs[0],
          latestDate: runs[runs.length - 1],
        },
      ];
    });
}

/**
 * Loads and builds everything the Needs you list uses; one loader for every consumer so they can't disagree
 * on what needs you or how many.
 */
export async function loadNeedsYou(
  now: Date = new Date(),
  funding?: FundingInputs
): Promise<{
  shown: NeedsYouItem[];
  dismissed: NeedsYouItem[];
  incomplete: boolean;
  shortfalls: AccountShortfall[];
}> {
  // Each source is read on its own: one that fails drops only its own entries from the list instead of
  // blanking Needs you, and (below) stops stale dismissals being pruned on an incomplete picture.
  let incomplete = false;
  const isolate = <T>(read: Promise<T>, fallback: T): Promise<T> =>
    read.catch(() => {
      incomplete = true;
      return fallback;
    });
  const hideSensitive = getCachedHideSensitiveAmounts();
  const [
    emis,
    budgets,
    backup,
    comparison,
    tidy,
    dismissedKeys,
    patterns,
    hiddenSuggestions,
    cardCycles,
    shortfalls,
    toRecord,
  ] = await Promise.all([
    isolate(listUnpaidEmis(addDaysToIsoDate(toLocalIsoDate(now), EMI_DAYS_AHEAD)), []),
    isolate(listBudgetsForMonth(periodMonthOf(now), hideSensitive), []),
    isolate(
      Promise.all([
        getLocalBackupFolderUri(),
        getLastLocalBackupResult(),
        getBackupNudgeSnoozedUntil(),
        countTransactions(),
        getLastOffPhoneCopyAt(),
      ]).then(([folderUri, lastResult, snoozedUntil, transactionCount, offPhoneCopyAt]) => ({
        folderUri,
        lastResult,
        snoozedUntil,
        transactionCount,
        offPhoneCopyAt,
      })),
      null
    ),
    isolate(
      getPeriodComparison('month', now).then((c) => privateComparison(c, hideSensitive)),
      null
    ),
    isolate(getTidyUpReport(), null),
    isolate(getNeedsYouDismissed(), [] as string[]),
    isolate(findMonthlyPatterns(toLocalIsoDate(now)), []),
    isolate(getHiddenSubscriptionSuggestions(), [] as string[]),
    isolate(listCardCycles(toLocalIsoDate(now)), []),
    hideSensitive ? [] : isolate(loadShortfalls(toLocalIsoDate(now), funding), []),
    isolate(listToRecord(toLocalIsoDate(now), hideSensitive), []),
  ]);
  const items = buildNeedsYouItems({
    emis,
    budgets,
    backup: backup ?? { folderUri: null, lastResult: null, snoozedUntil: null },
    transactionCount: backup?.transactionCount ?? 0,
    growing: comparison
      ? findTopGrowingCategory(comparison.current.categoryBreakdown, comparison.previous.categoryBreakdown)
      : null,
    tidyCount: tidy ? tidyUpCount(tidy) : 0,
    // A savings or investment charge (an SIP) says its amount, so it stays out while those are hidden.
    monthlyPatterns: hideSensitive ? patterns.filter((p) => !p.isSensitive) : patterns,
    cardBills: cardCycles,
    shortfalls,
    toRecord,
    today: toLocalIsoDate(now),
    now,
  });
  // A dismissal whose item is gone (its situation changed, so its key did) is dead weight: drop it. Only on a
  // complete picture, or a failed read would look like "nothing needs you" and wipe live dismissals.
  if (!incomplete) {
    const live = new Set(items.map((i) => i.key));
    // With amounts hidden, a forecast, budget or category left out of the list says nothing about whether what was
    // dismissed has been resolved.
    const unknown = (k: string) =>
      hideSensitive && HIDDEN_WITH_AMOUNTS.some((prefix) => k.startsWith(prefix));
    const stale = new Set(dismissedKeys.filter((k) => !live.has(k) && !unknown(k)));
    if (stale.size) {
      await updateDismissed((keys) => keys.filter((k) => !stale.has(k))).catch(() => {});
    }
  }
  // A charge hidden on Recurring counts as dismissed here too, so it can be
  // brought back from either place.
  const hiddenPatternKeys = patterns
    .filter((p) => hiddenSuggestions.includes(p.key) || hiddenSuggestions.includes(`sub-${p.categoryId}`))
    .map((p) => lookMonthlyKey(p.key));
  return { ...splitDismissed(items, [...dismissedKeys, ...hiddenPatternKeys]), incomplete, shortfalls };
}

const LOOKS_MONTHLY = 'looks-monthly-';
const lookMonthlyKey = (suggestionKey: string) => LOOKS_MONTHLY + suggestionKey;

/**
 * Dismissals are a read-modify-write of one setting; run them one at a time so a ✕ and a prune (or two ✕s)
 * can't overwrite each other.
 */
let dismissedQueue: Promise<unknown> = Promise.resolve();
function updateDismissed(change: (keys: string[]) => string[]): Promise<void> {
  const run = dismissedQueue.then(async () => setNeedsYouDismissed(change(await getNeedsYouDismissed())));
  dismissedQueue = run.catch(() => {});
  return run;
}

/** ✕ on an item: hidden until its situation changes (its key changes with it). */
export async function dismissNeedsYou(key: string): Promise<void> {
  // A "looks monthly" charge is one thing in two places: hiding it here hides it on Recurring too.
  if (key.startsWith(LOOKS_MONTHLY)) return hideSubscriptionSuggestion(key.slice(LOOKS_MONTHLY.length));
  await updateDismissed((keys) => [...keys, key]);
}

/** Undoes a dismiss. */
export async function restoreNeedsYou(key: string): Promise<void> {
  if (key.startsWith(LOOKS_MONTHLY)) {
    const suggestion = key.slice(LOOKS_MONTHLY.length);
    await unhideSubscriptionSuggestion(suggestion);
    // A legacy dismissal covered the whole category, before per-currency keys existed.
    const legacy = suggestion.replace(/:[A-Z]{3}$/, '');
    if (legacy !== suggestion) await unhideSubscriptionSuggestion(legacy);
    return;
  }
  await updateDismissed((keys) => keys.filter((k) => k !== key));
}

/** "Later" on the no-backup reminder. */
export async function snoozeBackupReminder(now: Date = new Date()): Promise<void> {
  await setBackupNudgeSnoozedUntil(new Date(now.getTime() + BACKUP_SNOOZE_DAYS * 86400000).toISOString());
}

/** Undoes a snooze: the reminder is due again straight away. */
export async function unsnoozeBackupReminder(): Promise<void> {
  await setBackupNudgeSnoozedUntil(new Date(0).toISOString());
}
