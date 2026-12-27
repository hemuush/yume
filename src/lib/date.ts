/**
 * Local date as YYYY-MM-DD from local fields, never `toISOString()`: it converts to UTC and rolls the date
 * back a day in positive-offset zones (e.g. India, UTC+5:30) until local time passes UTC midnight.
 */
export function toLocalIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds whole months in local-calendar space (no UTC parse); a missing day clamps to the month's last day.
 * `anchorDay` (default: isoDate's day) keeps the due day when stepping from a clamped date: Feb 28 -> Mar 31.
 */
export function addMonthsToIsoDate(isoDate: string, months: number, anchorDay?: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const firstOfTarget = new Date(year, month - 1 + months, 1);
  const targetYear = firstOfTarget.getFullYear();
  const targetMonth = firstOfTarget.getMonth();
  const lastDayOfTarget = new Date(targetYear, targetMonth + 1, 0).getDate();
  return toLocalIsoDate(new Date(targetYear, targetMonth, Math.min(anchorDay ?? day, lastDayOfTarget)));
}

/** The day-of-month (1–31) of a YYYY-MM-DD date — the `anchorDay` a schedule keeps across clamped months. */
export function dayOfIsoDate(isoDate: string): number {
  return Number(isoDate.split('-')[2]);
}

/**
 * First date after `today` on the same day of the month as `isoDate`: where a monthly rule made from a past
 * entry next runs (a 31st lands on each month's last day).
 */
export function nextMonthlyDateAfter(isoDate: string, today: string): string {
  const day = dayOfIsoDate(isoDate);
  let next = addMonthsToIsoDate(isoDate, 1, day);
  while (next <= today) next = addMonthsToIsoDate(next, 1, day);
  return next;
}

/**
 * Adds whole days to a YYYY-MM-DD date, entirely in local-calendar space —
 * same UTC-round-trip pitfall as addMonthsToIsoDate above, avoided the same way.
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return toLocalIsoDate(new Date(year, month - 1, day + days));
}

/**
 * Parses a YYYY-MM-DD string as local midnight, not UTC: `new Date(iso)` is UTC and reads as the previous
 * local day in negative-offset zones once hour math like `.setHours(0,0,0,0)` is involved.
 */
export function parseLocalIsoDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Whole days from `from` to `to` (YYYY-MM-DD), negative when `to` is earlier. Rounded, because a day that changes
 * the clocks is 23 or 25 hours long.
 */
export function wholeDaysBetween(from: string, to: string): number {
  return Math.round((parseLocalIsoDate(to).getTime() - parseLocalIsoDate(from).getTime()) / 86400000);
}

/**
 * Whole calendar months from `from` to `to` (YYYY-MM-DD), floored: 2025-09-05 to 2026-09-04 is 11, not 12.
 * Sanity-checks "installments already paid" against a loan's start date.
 */
export function monthsBetweenIsoDates(from: string, to: string): number {
  const a = parseLocalIsoDate(from);
  const b = parseLocalIsoDate(to);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months -= 1;
  return Math.max(0, months);
}

/**
 * Whole days from local midnight today to a YYYY-MM-DD date: negative if past, 0 if today.
 * Shared by every EMI/bill countdown so they all round the same way.
 */
export function daysUntilIsoDate(isoDate: string, reference = new Date()): number {
  const today = new Date(reference.getTime());
  today.setHours(0, 0, 0, 0);
  const target = parseLocalIsoDate(isoDate);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

/** "Today", "Yesterday", or a short date like "27 Sep" — a past day said the way a person would. */
export function dayLabel(isoDate: string): string {
  const days = daysUntilIsoDate(isoDate);
  if (days === 0) return 'Today';
  if (days === -1) return 'Yesterday';
  return parseLocalIsoDate(isoDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Whether a route param (or any string) is a plain YYYY-MM-DD date. */
export function isIsoDate(v: string | undefined): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && toLocalIsoDate(parseLocalIsoDate(v)) === v;
}

/**
 * Every ISO date from `from` to `to` inclusive, in order, for UIs needing one entry per calendar day
 * (e.g. a bar per day in a spend chart).
 */
export function isoDatesInRange(from: string, to: string): string[] {
  const dates: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    dates.push(cursor);
    cursor = addDaysToIsoDate(cursor, 1);
  }
  return dates;
}

/** A stored date must survive a local calendar round-trip, not just match YYYY-MM-DD. */
export function assertValidIsoDate(value: string): void {
  if (!isIsoDate(value)) {
    throw new Error('Pick a valid date');
  }
}

/** How many days of the month are still to come after `now`'s date (the last day has none left). */
export function daysLeftInMonth(now: Date): number {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(0, last - now.getDate());
}

/**
 * The local calendar day a row was created, from its `created_at`. SQLite's `datetime('now')` is UTC ("YYYY-MM-DD HH:MM:SS", no
 * zone), so slicing it gives the UTC date, which can be a day off the local date
 * everything else uses. A date-only or unparseable value falls back to its first ten characters.
 */
export function createdLocalDate(createdAt: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/.exec(
    createdAt
  );
  if (!m) return createdAt.slice(0, 10);
  const parsed = new Date(`${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}${m[3] ?? 'Z'}`);
  return Number.isNaN(parsed.getTime()) ? createdAt.slice(0, 10) : toLocalIsoDate(parsed);
}
