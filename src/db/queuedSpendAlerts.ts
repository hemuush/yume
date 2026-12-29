import { getHideSensitiveAmounts, removeBudgetNudgesSent, removeSpendSpikesSent } from './settings';
import { BUDGET_NUDGE_PCT, budgetNudgeKey, listBudgetsForMonth } from './budgetList';
import { listCategories } from './categoryList';
import { findTopGrowingCategory, getPeriodComparison } from './reports';
import { budgetAlertCopy, spikeCopy } from '@/lib/notificationCopy';
import { NOTIFICATION_ROUTES, type QueuedAlert } from '@/lib/notificationPlan';
import { formatMoney } from '@/lib/money';
import { formatPctChange } from '@/lib/format';
import { daysLeftInMonth, parseLocalIsoDate, toLocalIsoDate } from '@/lib/date';

/**
 * Queued copy is a cache, never authority for today's privacy policy or financial figures. An alert the figures no longer
 * bear out (a mistyped amount was corrected) is dropped, and unless it was shown already it no longer counts as this
 * month's: the budget can say so when it is true. One dropped for privacy stays counted.
 */
export async function resolveQueuedSpendAlerts(alerts: QueuedAlert[]): Promise<QueuedAlert[]> {
  if (alerts.length === 0) return [];
  const hide = await getHideSensitiveAmounts();
  const categories = hide ? await listCategories(true) : [];
  const hiddenFamilies = new Set(categories.filter((c) => c.isSensitive).map((c) => c.parentId ?? c.id));
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const resolved: QueuedAlert[] = [];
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
      resolved.push({
        ...alert,
        route: '/budgets',
        ...budgetAlertCopy(
          source.level,
          budget.categoryName,
          formatMoney(budget.spentMinor),
          formatMoney(budget.effectiveLimitMinor),
          formatMoney(Math.max(0, budget.remainingMinor)),
          formatMoney(Math.max(0, budget.spentMinor - budget.effectiveLimitMinor)),
          source.periodMonth === toLocalIsoDate(new Date()).slice(0, 7)
            ? daysLeftInMonth(new Date())
            : undefined
        ),
      });
    } else if (source.kind === 'spike') {
      const category = categoriesById.get(source.categoryId);
      if (hide && (!category || hiddenFamilies.has(category.parentId ?? category.id))) continue;
      const comparison = await getPeriodComparison('month', parseLocalIsoDate(`${source.periodMonth}-01`));
      const top = findTopGrowingCategory(
        comparison.current.categoryBreakdown.filter((c) => c.categoryId === source.categoryId),
        comparison.previous.categoryBreakdown
      );
      if (top)
        resolved.push({
          ...alert,
          route: '/reports',
          ...spikeCopy(top.name, formatPctChange(top.pctChange)),
        });
      else if (!shown(alert)) cancelledSpikes.push(`${source.categoryId}:${source.periodMonth}`);
    }
  }
  if (cancelledNudges.length > 0) await removeBudgetNudgesSent(cancelledNudges);
  if (cancelledSpikes.length > 0) await removeSpendSpikesSent(cancelledSpikes);
  return resolved;
}
