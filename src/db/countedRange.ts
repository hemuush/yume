import { toLocalIsoDate } from '@/lib/date';

/**
 * The part of a period that has happened: one still running ends today, so an entry counts from its day on every
 * screen, as it does on Home. A period wholly past, or wholly to come, is returned as it is.
 */
export function countedRange<T extends { start: string; end: string }>(range: T): T {
  const today = toLocalIsoDate(new Date());
  return range.start <= today && today < range.end ? { ...range, end: today } : range;
}
