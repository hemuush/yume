import { toLocalIsoDate } from './date';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Whole month names or their usual short forms only: "2 market" or "jane 5" are words, not 2 Mar / 5 Jan.
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
// "24 sep", "24 september", "sep 24", "24/9", "24-9", "24.9" — day first, as dates are written here.
const DAY_MONTH_NAME = new RegExp(`(?:^|\\s)(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}(?=\\s|$)`, 'i');
const MONTH_NAME_DAY = new RegExp(`(?:^|\\s)${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=\\s|$)`, 'i');
const DAY_SLASH_MONTH = /(?:^|\s)(\d{1,2})[/.-](\d{1,2})(?=\s|$)/;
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

/**
 * Activity search query: a day ("24 sep", "sep 24", "24/9") becomes a date filter, other words match as text,
 * and numbers match amounts too: a whole one matches what rounds to it or starts with it (₹183.50-₹184.99), as entries show
 * their paise and totals don't; paise are exact.
 */
export function parseSearchQuery(query: string, today: string = toLocalIsoDate(new Date())): ParsedSearch {
  let rest = ` ${query.trim()} `;
  let date: string | null = null;

  const named = DAY_MONTH_NAME.exec(rest) ?? MONTH_NAME_DAY.exec(rest);
  if (named) {
    const dayFirst = /^\s*\d/.test(named[0]);
    const day = Number(dayFirst ? named[1] : named[2]);
    const month = MONTHS.indexOf((dayFirst ? named[2] : named[1]).toLowerCase().slice(0, 3)) + 1;
    date = resolveDate(day, month, today);
    if (date) rest = rest.replace(named[0], ' ');
  } else {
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

  return { date, words };
}
