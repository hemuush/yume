import { parseLocalIsoDate } from '@/lib/date';

/** Where `today` is in its month. */
export function monthDayInfo(today: string): { day: number; daysInMonth: number; daysLeft: number } {
  const d = parseLocalIsoDate(today);
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return { day: d.getDate(), daysInMonth, daysLeft: daysInMonth - d.getDate() };
}
