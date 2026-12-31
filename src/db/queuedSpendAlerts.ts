import {
  getBudgetNudgesSent,
  getHideSensitiveAmounts,
  removeBudgetNudgesSent,
  removeSpendSpikesSent,
} from './settings';
import {
  BUDGET_NUDGE_PCT,
  budgetNudgeKey,
  listBudgetsForMonth,
  periodMonthOf,
  type BudgetProgress,
} from './budgetList';
import { listCategories } from './categoryList';
import { findTopGrowingCategory, getPeriodComparison } from './reports';
import { budgetAlertCopy, spikeCopy } from '@/lib/notificationCopy';
import { NOTIFICATION_ROUTES, type QueuedAlert, type ResolvedAlert } from '@/lib/queuedAlert';
import { formatMoney } from '@/lib/money';
import { formatPctChange } from '@/lib/format';
import { addMonthsToIsoDate, daysLeftInMonth, parseLocalIsoDate, toLocalIsoDate } from '@/lib/date';
import { longMonth } from '@/lib/dateLabels';

/**
 * The alerts that no longer hold for these budgets: one that is below a level again may say it once more when it is
 * really reached. A budget with an alert still in the queue is left to resolveQueuedSpendAlerts.
 */
export function outdatedNudges(budgets: BudgetProgress[], queue: QueuedAlert[]): string[] {
  const queued = new Set(queue.map((a) => a.source?.kind === 'budget' && a.source.budgetId));
  return budgets.flatMap((b) => {
    if (queued.has(b.budget.id) || b.overBudget) return [];
    const key = (level: 'near' | 'over') => budgetNudgeKey(b.budget.id, b.budget.periodMonth, level);
    return b.percentUsed < BUDGET_NUDGE_PCT ? [key('over'), key('near')] : [key('over')];
  });
}

/**
 * Whatever brought a budget back under its limit (a raised limit, an undo, an entry deleted from a friend or a refund),
 * its alert can come again. Runs with every reminder rebuild, which follows each of those. Never throws.
 */
async function forgetOutdatedNudges(queue: QueuedAlert[]): Promise<void> {
  try {
    const month = periodMonthOf();
    if (!(await getBudgetNudgesSent()).some((key) => key.split(':')[1] === month)) return;
    await removeBudgetNudgesSent(outdatedNudges(await listBudgetsForMonth(month), queue));
  } catch (e) {
    console.warn('Budget alerts already sent could not be checked:', e);
  }
}

/**
 * Queued copy is a cache, never authority for today's privacy policy or financial figures. An alert the figures no longer
 * bear out (a mistyped amount was corrected) is dropped, and unless it was shown already it no longer counts as this
 * month's: the budget can say so when it is true. One dropped for privacy stays counted.
 */
export async function resolveQueuedSpendAlerts(alerts: QueuedAlert[]): Promise<ResolvedAlert[]> {
  await forgetOutdatedNudges(alerts);
  if (alerts.length === 0) return [];
  const hide = await getHideSensitiveAmounts();
  const categories = hide ? await listCategories(true) : [];
  const hiddenFamilies = new Set(categories.filter((c) => c.isSensitive).map((c) => c.parentId ?? c.id));
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const resolved: ResolvedAlert[] = [];
  const cancelledNudges: string[] = [];
  const cancelledSpikes: string[] = [];
  const shown = (alert: QueuedAlert) =>
    !!alert.scheduledFor && new Date(alert.scheduledFor).getTime() <= Date.now();
  for (const alert of alerts) {
    const source = alert.source;
    if (!source) {
      // A legacy payload cannot prove which category/family its text describes. Drop it on hide.
      if (
        !hide &&
        [alert.title, alert.body, alert.extra].every((s) => typeof s === 'string') &&
        NOTIFICATION_ROUTES.includes(alert.route)
      )
        resolved.push(alert);
      continue;
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(source.periodMonth)) continue;
    if (source.kind === 'budget' && (source.level === 'near' || source.level === 'over')) {
      const budget = (await listBudgetsForMonth(source.periodMonth, hide)).find(
        (b) => b.budget.id === source.budgetId
      );
      if (!budget) continue;
      if (source.level === 'over' ? !budget.overBudget : budget.percentUsed < BUDGET_NUDGE_PCT) {
        if (!shown(alert)) {
          cancelledNudges.push(budgetNudgeKey(source.budgetId, source.periodMonth, source.level));
          if (source.nearToo)
            cancelledNudges.push(budgetNudgeKey(source.budgetId, source.periodMonth, 'near'));
        }
        continue;
      }
      // Past the limit now: the "over" alert says it instead.
      if (source.level === 'near' && budget.overBudget) continue;
      const first = `${source.periodMonth}-01`;
      const wordsOn = (day: Date) => {
        const current = toLocalIsoDate(day).slice(0, 7) === source.periodMonth;
        return budgetAlertCopy(
          source.level,
          budget.categoryName,
          formatMoney(budget.spentMinor),
          formatMoney(budget.effectiveLimitMinor),
          formatMoney(Math.max(0, budget.remainingMinor)),
          formatMoney(Math.max(0, budget.spentMinor - budget.effectiveLimitMinor)),
          current ? daysLeftInMonth(day) : undefined,
          current ? undefined : longMonth(first)
        );
      };
      resolved.push({ ...alert, route: '/budgets', ...wordsOn(new Date()), wordsOn });
    } else if (source.kind === 'spike') {
      const category = categoriesById.get(source.categoryId);
      if (hide && (!category || hiddenFamilies.has(category.parentId ?? category.id))) continue;
      const comparison = await getPeriodComparison('month', parseLocalIsoDate(`${source.periodMonth}-01`));
      const top = findTopGrowingCategory(
        comparison.current.categoryBreakdown.filter((c) => c.categoryId === source.categoryId),
        comparison.previous.categoryBreakdown
      );
      if (top) {
        const first = `${source.periodMonth}-01`;
        const wordsOn = (day: Date) =>
          spikeCopy(
            top.name,
            formatPctChange(top.pctChange),
            toLocalIsoDate(day).slice(0, 7) === source.periodMonth
              ? undefined
              : { month: longMonth(first), before: longMonth(addMonthsToIsoDate(first, -1)) }
          );
        resolved.push({ ...alert, route: '/reports', ...wordsOn(new Date()), wordsOn });
      } else if (!shown(alert)) cancelledSpikes.push(`${source.categoryId}:${source.periodMonth}`);
    }
  }
  if (cancelledNudges.length > 0) await removeBudgetNudgesSent(cancelledNudges);
  if (cancelledSpikes.length > 0) await removeSpendSpikesSent(cancelledSpikes);
  return resolved;
}
