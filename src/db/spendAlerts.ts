import { getDb } from './client';
import {
  getNotificationPrefs,
  getSpendSpikesSent,
  addSpendSpikeSent,
  getBudgetNudgesSent,
  addBudgetNudgesSent,
  addQueuedAlerts,
  getAlertQueue,
  setAlertQueue,
  removeBudgetNudgesSent,
  getCachedHideSensitiveAmounts,
} from './settings';
import { rebuildNotificationsAfterCommit } from './afterCommit';
import { budgetAlertCopy, spikeCopy } from '@/lib/notificationCopy';
import type { QueuedAlert } from '@/lib/notificationPlan';
import { carryBudgetsForward } from './budgetCarry';
import {
  listBudgetsForMonth,
  dueBudgetNudge,
  budgetNudgeKey,
  periodMonthOf,
  BUDGET_NUDGE_PCT,
  type BudgetProgress,
} from './budgets';
import { resolveQueuedSpendAlerts } from './queuedSpendAlerts';
import { formatMoney } from '@/lib/money';
import { formatPctChange } from '@/lib/format';
import { getPeriodComparison, findTopGrowingCategory } from './reports';
import { privateComparison } from '@/lib/privateSummary';
import { daysLeftInMonth, toLocalIsoDate } from '@/lib/date';

/** Budget and spending-jump checks run right after an expense is saved (re-exported from ./ledger). */

/**
 * After an expense, checks its category's budget (80%/over) and month-over-month spend jump. Alerts are queued
 * for the next notification time (see planNotifications). A split defers the rebuild until every part is queued.
 */
export async function queueSpendAlerts(
  categoryId: string,
  { deferRebuild = false }: { deferRebuild?: boolean } = {}
): Promise<void> {
  try {
    const prefs = await getNotificationPrefs();
    if (!prefs.overspendAlerts) return;

    // getPeriodComparison's breakdown is rolled up to top-level categories, so resolve this category to its
    // top-level ancestor too, or a subcategory expense (e.g. "Zomato") would never match `top.categoryId`.
    const db = await getDb();
    const row = await db.getFirstAsync<{ parent_id: string | null }>(
      'SELECT parent_id FROM categories WHERE id = ?',
      [categoryId]
    );
    const topLevelCategoryId = row?.parent_id ?? categoryId;

    await dropUntrueAlerts().catch((e) => console.warn('Waiting spending alerts could not be checked:', e));

    const queuedAt = new Date().toISOString();
    const alerts: QueuedAlert[] = [];

    const budgetAlerts = await budgetAlertsFor(categoryId, topLevelCategoryId, queuedAt).catch(() => []);
    alerts.push(...budgetAlerts.map((b) => b.alert));

    const spike = await spikeAlertFor(topLevelCategoryId, queuedAt).catch(() => null);
    if (spike) alerts.push(spike.alert);

    await addQueuedAlerts(alerts);
    // "Already nudged" is recorded only once the alert is safely queued, so a failed queue write retries
    // next time instead of silently losing the alert for the month.
    const nudgeKeys = budgetAlerts.flatMap((b) => b.nudgeKeys);
    if (nudgeKeys.length > 0) await addBudgetNudgesSent(nudgeKeys).catch(() => {});
    if (spike) await addSpendSpikeSent(spike.monthKey).catch(() => {});
  } finally {
    // Never lets a notification-scheduler failure replace (or mask) the real outcome of the check.
    if (!deferRebuild) void rebuildNotificationsAfterCommit();
  }
}

/** Takes waiting alerts that a correction made untrue off the queue, so this check starts from what is really so. */
async function dropUntrueAlerts(): Promise<void> {
  const queue = await getAlertQueue();
  if (queue.length === 0) return;
  const live = new Set((await resolveQueuedSpendAlerts(queue)).map((a) => a.id));
  const kept = queue.filter((a) => live.has(a.id));
  if (kept.length < queue.length) await setAlertQueue(kept, queue);
}

/** What the checks after a correction need of an entry: a row as stored. */
interface CheckedRow {
  type?: unknown;
  category_id?: unknown;
  date?: unknown;
  is_refund?: unknown;
}

/** The categories whose spending this month these entries are part of. */
function categoriesThisMonth(rows: CheckedRow[]): string[] {
  const month = periodMonthOf();
  return [
    ...new Set(
      rows
        .filter((r) => String(r.date).startsWith(month) && (r.type === 'expense' || !!r.is_refund))
        .map((r) => r.category_id)
        .filter((id): id is string => typeof id === 'string')
    ),
  ];
}

/**
 * After an entry was edited or put back: checks its budgets and spending jump as a new expense would, then rebuilds
 * reminders. Never throws: the write is already committed.
 */
export async function recheckSpendAlerts(rows: CheckedRow[]): Promise<void> {
  for (const categoryId of categoriesThisMonth(rows))
    await queueSpendAlerts(categoryId, { deferRebuild: true }).catch(() => {});
  await rebuildNotificationsAfterCommit();
}

/**
 * After an entry was corrected or deleted: a budget whose alert was already shown, but which is below that level again,
 * may say it once more when it is really reached. An alert still waiting is left to resolveQueuedSpendAlerts. Resolves to
 * what was cleared, for an undo. Never throws.
 */
export async function rearmBudgetAlerts(rows: CheckedRow[]): Promise<string[]> {
  try {
    const categoryIds = categoriesThisMonth(rows);
    if (categoryIds.length === 0 || (await getBudgetNudgesSent()).length === 0) return [];
    const budgets = await listBudgetsForMonth();
    const waiting = new Set(
      (await getAlertQueue()).map((a) => a.source?.kind === 'budget' && a.source.budgetId)
    );
    const cleared: string[] = [];
    for (const b of await budgetsOver(categoryIds, budgets)) {
      if (waiting.has(b.budget.id) || b.overBudget) continue;
      cleared.push(budgetNudgeKey(b.budget.id, b.budget.periodMonth, 'over'));
      if (b.percentUsed < BUDGET_NUDGE_PCT)
        cleared.push(budgetNudgeKey(b.budget.id, b.budget.periodMonth, 'near'));
    }
    return cleared.length > 0 ? await removeBudgetNudgesSent(cleared) : [];
  } catch (e) {
    console.warn('Budget alerts could not be reset after a correction:', e);
    return [];
  }
}

/** What a delete made possible again, by the undo that would put the entry back. */
const rearmedByDelete = new WeakMap<object, string[]>();

/** rearmBudgetAlerts for deleted entries. `undo` is the snapshot the delete hands back. */
export async function rearmAfterDelete(undo: object, rows: CheckedRow[]): Promise<void> {
  rearmedByDelete.set(undo, await rearmBudgetAlerts(rows));
}

/** After that undo: an alert already shown for these very entries isn't sent again, then the usual checks. */
export async function recheckAfterUndo(undo: object, rows: CheckedRow[]): Promise<void> {
  const shown = rearmedByDelete.get(undo) ?? [];
  rearmedByDelete.delete(undo);
  if (shown.length > 0) await addBudgetNudgesSent(shown).catch(() => {});
  await recheckSpendAlerts(rows);
}

/** The budgets on these categories and on their parents. */
async function budgetsOver(categoryIds: string[], budgets: BudgetProgress[]): Promise<BudgetProgress[]> {
  if (budgets.length === 0) return [];
  const db = await getDb();
  const ids = new Set(categoryIds);
  for (const id of categoryIds) {
    const row = await db.getFirstAsync<{ parent_id: string | null }>(
      'SELECT parent_id FROM categories WHERE id = ?',
      [id]
    );
    if (row?.parent_id) ids.add(row.parent_id);
  }
  return budgets.filter((b) => ids.has(b.budget.categoryId));
}

/**
 * A budget passing 80% of its limit, and going over: each once per budget per month (see dueBudgetNudge).
 * Both the category's own budget and its parent's are checked: the parent's counts subcategory spending too, so either
 * can be the one that ran out.
 */
async function budgetAlertsFor(
  categoryId: string,
  topLevelCategoryId: string,
  queuedAt: string
): Promise<{ alert: QueuedAlert; nudgeKeys: string[] }[]> {
  await carryBudgetsForward().catch(() => 0);
  // A notification shows on the lock screen, so with privacy on it never speaks of a savings category.
  const budgets = await listBudgetsForMonth(undefined, getCachedHideSensitiveAmounts());
  const sent = await getBudgetNudgesSent();
  return budgets
    .filter((b) => b.budget.categoryId === categoryId || b.budget.categoryId === topLevelCategoryId)
    .flatMap((b) => budgetAlertOf(b, sent, queuedAt) ?? []);
}

function budgetAlertOf(
  budget: BudgetProgress,
  sent: string[],
  queuedAt: string
): { alert: QueuedAlert; nudgeKeys: string[] } | null {
  const { id: budgetId, periodMonth } = budget.budget;
  const nearKey = budgetNudgeKey(budgetId, periodMonth, 'near');
  const overKey = budgetNudgeKey(budgetId, periodMonth, 'over');
  const nearSent = sent.includes(nearKey);
  const level = dueBudgetNudge(budget, { near: nearSent, over: sent.includes(overKey) });
  if (!level) return null;
  return {
    // Going straight past the limit counts as having had the 80% one too.
    nudgeKeys: level === 'over' ? [nearKey, overKey] : [nearKey],
    alert: {
      id: `budget:${budgetNudgeKey(budgetId, periodMonth, level)}`,
      queuedAt,
      route: '/budgets',
      source: {
        kind: 'budget',
        budgetId,
        periodMonth,
        level,
        ...(level === 'over' && !nearSent ? { nearToo: true } : {}),
      },
      ...budgetAlertCopy(
        level,
        budget.categoryName,
        formatMoney(budget.spentMinor),
        formatMoney(budget.effectiveLimitMinor),
        formatMoney(Math.max(0, budget.remainingMinor)),
        formatMoney(Math.max(0, budget.spentMinor - budget.effectiveLimitMinor)),
        periodMonth === toLocalIsoDate(new Date()).slice(0, 7) ? daysLeftInMonth(new Date()) : undefined
      ),
    },
  };
}

async function spikeAlertFor(
  topLevelCategoryId: string,
  queuedAt: string
): Promise<{ alert: QueuedAlert; monthKey: string } | null> {
  const comparison = privateComparison(await getPeriodComparison('month'), getCachedHideSensitiveAmounts());
  const top = findTopGrowingCategory(
    comparison.current.categoryBreakdown,
    comparison.previous.categoryBreakdown
  );
  if (!top || top.categoryId !== topLevelCategoryId) return null;

  // One alert per category per month: otherwise the same top grower would queue a fresh alert after every
  // transaction logged that month.
  const monthKey = `${topLevelCategoryId}:${toLocalIsoDate(new Date()).slice(0, 7)}`;
  if ((await getSpendSpikesSent()).includes(monthKey)) return null;
  return {
    monthKey,
    alert: {
      id: `spike:${monthKey}`,
      queuedAt,
      route: '/reports',
      source: { kind: 'spike', categoryId: top.categoryId, periodMonth: monthKey.slice(-7) },
      ...spikeCopy(top.name, formatPctChange(top.pctChange)),
    },
  };
}
