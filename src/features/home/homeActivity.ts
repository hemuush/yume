import { listTransactions } from '@/db/ledger';
import { getDailyExpenseTotals, getRangeComparison, type PeriodComparison } from '@/db/reports';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import {
  previousRangeFor,
  weekCompareLabel,
  weekContaining,
} from '@/features/transactions/transactions.helpers';
import type { Transaction } from '@/types';

/** The latest entries Home lists under Activity. */
const ENTRIES = 3;

export interface ActivityDaySpend {
  /** YYYY-MM-DD. */
  key: string;
  totalMinor: number;
  /** Not here yet, or a day of the neighbouring month: its capsule stays empty. */
  blank: boolean;
  today: boolean;
}

/** What Home's Activity tile says of the week: the same week, and the same comparison, as Activity itself. */
export interface ActivityPeek {
  entries: Transaction[];
  comparison: PeriodComparison;
  /** What the week is set against: "last week", or "same days last week" part way through one. */
  compareLabel: string;
  /** Sunday to Saturday. */
  days: ActivityDaySpend[];
}

export async function loadActivityPeek(today: string, hideAmounts: boolean): Promise<ActivityPeek> {
  const week = weekContaining(parseLocalIsoDate(today));
  const before = previousRangeFor({ fromDate: week.start, toDate: week.end }, 'week', today);
  const [entries, comparison, daily] = await Promise.all([
    listTransactions({ toDate: today, limit: ENTRIES }),
    getRangeComparison(
      { start: week.start, end: week.end },
      { start: before.fromDate, end: before.toDate },
      'week'
    ),
    getDailyExpenseTotals({ start: week.start, end: today }, hideAmounts),
  ]);
  const spent = new Map(daily.map((d) => [d.date, d.totalMinor]));
  const sunday = addDaysToIsoDate(week.start, -parseLocalIsoDate(week.start).getDay());
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToIsoDate(sunday, i);
    const blank = key < week.start || key > today;
    return { key, totalMinor: blank ? 0 : (spent.get(key) ?? 0), blank, today: key === today };
  });
  return { entries, comparison, compareLabel: weekCompareLabel(week, today), days };
}
