import { toLocalIsoDate } from './date';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Whole month names or their usual short forms only: "2 market" or "jane 5" are words, not 2 Mar / 5 Jan.
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
// "24 sep", "24 september", "sep 24", "24/9", "24-9", "24.9" — day first, as dates are written here.
const DAY_MONTH_NAME = new RegExp(`(?:^|\\s)(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}(?=\\s|$)`, 'i');
const MONTH_NAME_DAY = new RegExp(`(?:^|\\s)${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=\\s|$)`, 'i');
const DAY_SLASH_MONTH = /(?:^|\s)(\d{1,2})[/.-](\d{1,2})(?=\s|$)/;
// The same days with a year: "24 sep 2025", "24-Sep-2025", "sep 24, 2025", "24/9/2025", "24/9/25", "2025-09-24"; and a month of one year: "sep 2025".
const DAY_MONTH_YEAR = new RegExp(
  `(?:^|\\s)(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+${MONTH}(?:,?\\s+|-)(\\d{4})(?=\\s|$)`,
  'i'
);
const MONTH_DAY_YEAR = new RegExp(
  `(?:^|\\s)${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?=\\s|$)`,
  'i'
);
const NUMERIC_DAY_YEAR = /(?:^|\s)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?=\s|$)/;
const ISO_DAY = /(?:^|\s)(\d{4})-(\d{1,2})-(\d{1,2})(?=\s|$)/;
const MONTH_YEAR = new RegExp(`(?:^|\\s)${MONTH}\\s+(\\d{4})(?=\\s|$)`, 'i');
// "184", "1807", "₹1,807", "$1,807.50" — an amount as it is shown or typed, with any currency sign.
const AMOUNT = /^\p{Sc}?(\d{1,3}(?:,\d{2,3})*|\d+)(\.\d{1,2})?$/u;

interface SearchWord {
  /** Matched as text against the note, category and account names. */
  text: string;
  /** Also matches an amount in this minor-unit range (inclusive), when the word is a number. */
  amountMinor?: { min: number; max: number };
}

interface ParsedSearch {
  /** A day named in the query ("24 sep"), as YYYY-MM-DD, or null. */
  date: string | null;
  /** A month of a named year ("sep 2025"), as its first and last day. Left out when the query has none. */
  range?: { from: string; to: string };
  /** The rest of the query, word by word — every word has to match something. */
  words: SearchWord[];
}

/**
 * YYYY-MM-DD for the latest day/month up to today: this year, or last year when that date is still ahead. 29 February
 * goes back to the last leap year (at most 8 years away, across a century). Null if it isn't a real date.
 */
function resolveDate(day: number, month: number, today: string): string | null {
  const thisYear = Number(today.slice(0, 4));
  const yearsBack = day === 29 && month === 2 ? 8 : 1;
  for (let year = thisYear; year >= thisYear - yearsBack; year--) {
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) continue;
    const iso = toLocalIsoDate(d);
    if (iso <= today) return iso;
  }
  return null;
}

const monthOf = (name: string) => MONTHS.indexOf(name.toLowerCase().slice(0, 3)) + 1;
/** Years people have entries in. Outside it the number is an amount: "24 sep 2000" is ₹2,000 on 24 September. */
const isYear = (year: number, today: string) => {
  const now = Number(today.slice(0, 4));
  return year >= now - 15 && year <= now + 5;
};
/** The day as YYYY-MM-DD, or null when that year has no such day. */
function exactDate(day: number, month: number, year: number): string | null {
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day
    ? toLocalIsoDate(d)
    : null;
}

/** A day or a month named with its year, and the words it was written in. */
function readWithYear(
  text: string,
  today: string
): { found: string; date: string | null; range?: ParsedSearch['range'] } | null {
  const day = (found: string, d: string, month: number, y: string) => {
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    const date = isYear(year, today) ? exactDate(Number(d), month, year) : null;
    return date ? { found, date } : null;
  };
  const dayFirst = DAY_MONTH_YEAR.exec(text);
  if (dayFirst) return day(dayFirst[0], dayFirst[1], monthOf(dayFirst[2]), dayFirst[3]);
  const monthFirst = MONTH_DAY_YEAR.exec(text);
  if (monthFirst) return day(monthFirst[0], monthFirst[2], monthOf(monthFirst[1]), monthFirst[3]);
  const numeric = NUMERIC_DAY_YEAR.exec(text);
  if (numeric) return day(numeric[0], numeric[1], Number(numeric[2]), numeric[3]);
  const iso = ISO_DAY.exec(text);
  if (iso) return day(iso[0], iso[3], Number(iso[2]), iso[1]);
  const month = MONTH_YEAR.exec(text);
  if (!month || !isYear(Number(month[2]), today)) return null;
  const year = Number(month[2]);
  const from = new Date(year, monthOf(month[1]) - 1, 1);
  const to = new Date(year, monthOf(month[1]), 0);
  return { found: month[0], date: null, range: { from: toLocalIsoDate(from), to: toLocalIsoDate(to) } };
}

/**
 * The day or month as it was typed when it has a year ("sep 2025"), or null. A note often says the month it is for
 * ("Salary Sep 2025", paid on 1 October), so such an entry matches by its note too.
 */
export function writtenDate(query: string, today: string = toLocalIsoDate(new Date())): string | null {
  return readWithYear(` ${query.trim()} `, today)?.found.trim() ?? null;
}

/**
 * Activity search query: a day ("24 sep", "sep 24", "24/9", with or without a year) becomes a date filter, "sep 2025" a month, other words match as text,
 * and numbers match amounts too: a whole one matches what rounds to it or starts with it (₹183.50-₹184.99), as entries show
 * their paise and totals don't; paise are exact.
 */
export function parseSearchQuery(query: string, today: string = toLocalIsoDate(new Date())): ParsedSearch {
  let rest = ` ${query.trim()} `;
  let date: string | null = null;

  const withYear = readWithYear(rest, today);
  if (withYear) rest = rest.replace(withYear.found, ' ');
  date = withYear?.date ?? null;

  const named = withYear ? null : (DAY_MONTH_NAME.exec(rest) ?? MONTH_NAME_DAY.exec(rest));
  if (named) {
    const dayFirst = /^\s*\d/.test(named[0]);
    const day = Number(dayFirst ? named[1] : named[2]);
    const month = MONTHS.indexOf((dayFirst ? named[2] : named[1]).toLowerCase().slice(0, 3)) + 1;
    date = resolveDate(day, month, today);
    if (date) rest = rest.replace(named[0], ' ');
  } else if (!withYear) {
    const slashed = DAY_SLASH_MONTH.exec(rest);
    if (slashed) {
      date = resolveDate(Number(slashed[1]), Number(slashed[2]), today);
      if (date) rest = rest.replace(slashed[0], ' ');
    }
  }

  const words = rest
    .split(/\s+/)
    .filter(Boolean)
    .map((text): SearchWord => {
      const m = AMOUNT.exec(text);
      if (!m) return { text };
      const whole = Number(m[1].replace(/,/g, ''));
      if (m[2]) {
        const exact = Math.round((whole + Number(m[2])) * 100);
        return { text, amountMinor: { min: exact, max: exact } };
      }
      return { text, amountMinor: { min: Math.max(1, whole * 100 - 50), max: whole * 100 + 99 } };
    });

  return { date, ...(withYear?.range ? { range: withYear.range } : {}), words };
}
