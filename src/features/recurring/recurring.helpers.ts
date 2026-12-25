import { RecurringRule, RecurrenceFrequency } from '@/types';
import { monthlyCostMinor } from '@/db/subscriptions';

export function frequencyNoun(freq: RecurrenceFrequency, count: number): string {
  const plural = count === 1 ? '' : 's';
  switch (freq) {
    case 'daily':
      return `day${plural}`;
    case 'weekly':
      return `week${plural}`;
    case 'monthly':
      return `month${plural}`;
    case 'yearly':
      return `year${plural}`;
  }
}

/** "Every month", "Every 2 weeks". */
export function cadenceLabel(frequency: RecurrenceFrequency, intervalCount: number): string {
  const every = intervalCount === 1 ? '' : `${intervalCount} `;
  return `Every ${every}${frequencyNoun(frequency, intervalCount)}`;
}

export function ruleCadenceLabel(rule: RecurringRule): string {
  return cadenceLabel(rule.frequency, rule.intervalCount);
}

const TYPE_RANK: Record<RecurringRule['type'], number> = { expense: 0, income: 1, transfer: 2 };

/** Running rules in the order the list shows: expenses, then income, then transfers; biggest month first within each. */
export function sortRunning(rules: RecurringRule[]): RecurringRule[] {
  return [...rules].sort(
    (a, b) =>
      TYPE_RANK[a.type] - TYPE_RANK[b.type] ||
      monthlyCostMinor(b) - monthlyCostMinor(a) ||
      a.nextRunDate.localeCompare(b.nextRunDate)
  );
}
