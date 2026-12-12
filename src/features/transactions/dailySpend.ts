import type { Transaction } from '@/types';

/**
 * What was spent each day, for the calendar: expenses less money that came back on them as a refund, a day never
 * below zero, the same netting the bars and the headline use (see summariseExpenses in spendChart.ts).
 */
export function dailySpendMap(
  transactions: Transaction[],
  fromDate: string,
  toDate: string
): Map<string, number> {
  const byDay = new Map<string, number>();
  for (const tx of transactions) {
    const signed = tx.type === 'expense' ? tx.amountMinor : tx.isRefund ? -tx.amountMinor : null;
    if (signed == null || tx.date < fromDate || tx.date > toDate) continue;
    byDay.set(tx.date, (byDay.get(tx.date) ?? 0) + signed);
  }
  for (const [date, minor] of byDay) byDay.set(date, Math.max(0, minor));
  return byDay;
}
