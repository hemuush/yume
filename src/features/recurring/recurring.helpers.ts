import { RecurringRule, RecurrenceFrequency } from '@/types';
import { monthlyCostMinor } from '@/db/subscriptions';
import { advanceDate, keptSchedule } from '@/lib/recurrence';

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

/** The most "every N …" a rule may skip: far enough for any real bill, short of dates in the next century. */
export const MAX_INTERVAL: Record<RecurrenceFrequency, number> = {
  daily: 365,
  weekly: 104,
  monthly: 120,
  yearly: 10,
};

/** "Every N" as typed, kept inside what a rule may have, for a label or a preview while it is still being typed. */
export function typedInterval(text: string, frequency: RecurrenceFrequency): number {
  return Math.min(MAX_INTERVAL[frequency], Math.max(1, parseInt(text || '1', 10) || 1));
}

/**
 * The next dates an entry will run on as the form stands, up to `count` and never past its end. An edited rule on
 * the same date keeps its real day, as the save does: a 31st rule now sitting on the 30th still previews the 31st.
 */
export function previewRuns(
  {
    editing,
    startDate,
    frequency,
    interval,
    anchorDay,
    endDate,
  }: {
    editing: RecurringRule | null;
    startDate: string;
    frequency: RecurrenceFrequency;
    interval: number;
    /** A new entry's real day of the month, when its first date is a clamped one. */
    anchorDay: number | undefined;
    endDate: string | null;
  },
  count = 3
): string[] {
  if (endDate !== null && startDate > endDate) return [];
  // The next date can have been moved for this once; the ones after it follow the date it was moved from.
  const kept = keptSchedule(editing, { nextRunDate: startDate, frequency, intervalCount: interval });
  const anchor = anchorDay ?? kept.anchorDay;
  const runs = [startDate];
  let date = kept.scheduledDate ?? startDate;
  while (runs.length < count) {
    date = advanceDate(date, frequency, interval, anchor);
    if (endDate !== null && date > endDate) break;
    runs.push(date);
  }
  return runs;
}
