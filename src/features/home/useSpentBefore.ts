import { useEffect, useState } from 'react';
import { getPeriodSummary } from '@/db/reports';
import { dayMonth, longMonth } from '@/lib/dateLabels';
import { toLocalIsoDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { periodRange, previousPeriodRange, sameDaysRange, type PeriodCursor } from '@/lib/period';
import { roundedMinor } from '@/lib/round';

export interface SpentBefore {
  text: string;
  /** Less went out than then. */
  less: boolean;
}

/**
 * "₹2,310 less than by 12 Dec": this month's spending against the same days of the month before (a finished month,
 * against all of the one before). Read only while Spent is picked, so Home loads nothing extra otherwise. Null for a
 * year, or when the month before has nothing spent to set it against.
 */
export function useSpentBefore(periodKey: string, spentMinor: number, picked: boolean): SpentBefore | null {
  const [found, setFound] = useState<{ key: string; line: SpentBefore | null } | null>(null);
  const key = `${periodKey}:${spentMinor}`;

  useEffect(() => {
    if (!picked || !periodKey.startsWith('month:')) return;
    let cancelled = false;
    const cursor: PeriodCursor = { granularity: 'month', offset: Number(periodKey.slice('month:'.length)) };
    const now = new Date();
    const today = toLocalIsoDate(now);
    const whole = periodRange(cursor, now);
    const before = sameDaysRange(whole, previousPeriodRange(cursor, now), today);
    getPeriodSummary(before)
      .then((summary) => {
        const then = roundedMinor(summary.expenseMinor);
        if (cancelled) return;
        const difference = roundedMinor(spentMinor) - then;
        const against = cursor.offset === 0 ? `by ${dayMonth(before.end)}` : `in ${longMonth(before.start)}`;
        const line =
          then <= 0
            ? null
            : {
                text:
                  difference === 0
                    ? `The same as ${against}`
                    : `${formatMoney(Math.abs(difference))} ${difference < 0 ? 'less' : 'more'} than ${against}`,
                less: difference < 0,
              };
        setFound({ key, line });
      })
      // The figure above it still stands; the comparison is just left out.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [picked, periodKey, spentMinor, key]);

  return picked && found?.key === key ? found.line : null;
}
