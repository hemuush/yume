import { addDaysToIsoDate } from '@/lib/date';

/** The first day Home reads daily spending from: a week back or the 1st of the month, whichever is earlier. */
export function spendBarsStart(today: string): string {
  const weekAgo = addDaysToIsoDate(today, -6);
  const monthStart = `${today.slice(0, 7)}-01`;
  return weekAgo < monthStart ? weekAgo : monthStart;
}
