import { getDb } from './client';
import { toLocalIsoDate } from '@/lib/date';
import { cachedRead } from './readCache';
import { getDefaultCurrency } from './settings';
import { PUBLIC_CATEGORY_FAMILY } from './spendSql';
import { correctionsSql } from './valuationSql';
import type { DateRange } from '@/types';

/**
 * Money you had before Yume (the opening balances of bank, cash and wallet accounts, put right by "Set actual balance")
 * is never income, so it is not in a month's "left to spend" either. Moving it into savings must not take from the month then: a month can only put
 * aside what it has, and the rest came out of that older money.
 */
export interface MonthMoney {
  /** YYYY-MM */
  month: string;
  /** Income less spending. */
  keptMinor: number;
  /** Moved into savings and investments, less what came back out. */
  savedMinor: number;
}

export interface OlderMoney {
  /** How much of what the period moved into savings came from older money (negative: it was put back). */
  usedMinor: number;
  /** Older money still in hand after the period. */
  leftMinor: number;
}

/** Runs through `months` (oldest first) and says how much of the older money each one's savings used up. */
export function runOlderMoney(months: MonthMoney[], olderMinor: number): Map<string, number> {
  const used = new Map<string, number>();
  let carry = 0;
  let left = Math.max(0, olderMinor);
  let drawn = 0;
  for (const m of months) {
    const free = carry + m.keptMinor;
    // Savings beyond what the month has come from older money, as far as spending has not eaten into it already.
    // Money that comes back out of savings makes up for that first.
    const took =
      m.savedMinor > 0
        ? Math.max(0, Math.min(m.savedMinor - Math.max(0, free), left + Math.min(0, free)))
        : -Math.min(drawn, -m.savedMinor);
    carry = free - m.savedMinor + took;
    left -= took;
    drawn += took;
    if (took !== 0) used.set(m.month, took);
  }
  return used;
}

/**
 * For a period that has begun, entries dated after today are left out: what is entered for later has moved nothing.
 * One cut for every such period, so Home's reads of it share one pass over the ledger.
 */
const cutFor = (periodStart: string) => {
  const today = toLocalIsoDate(new Date());
  return periodStart <= today ? today : '9999-12-31';
};

function readOlderMoney(excludeSensitive: boolean, upTo: string) {
  return cachedRead(`olderMoney:${excludeSensitive}:${upTo}`, async () => {
    const db = await getDb();
    const currency = await getDefaultCurrency();
    const opening = await db.getFirstAsync<{ total: number | null }>(
      `SELECT SUM(a.opening_balance_minor + ${correctionsSql('a')}) AS total FROM accounts a
       WHERE a.type IN ('bank', 'cash', 'wallet') AND a.currency = ?`,
      [currency]
    );
    const olderMinor = Math.max(0, opening?.total ?? 0);
    const saved = await db.getAllAsync<{ month: string; total: number }>(
      `SELECT month, SUM(amount) AS total FROM (
         SELECT substr(t.date, 1, 7) AS month, t.amount_minor AS amount FROM accounts a
         JOIN transactions t ON t.to_account_id = a.id
         WHERE a.type = 'savings' AND a.currency = ? AND t.type = 'transfer' AND t.date <= ?
         UNION ALL
         SELECT substr(t.date, 1, 7), -t.amount_minor FROM accounts a
         JOIN transactions t ON t.account_id = a.id
         WHERE a.type = 'savings' AND a.currency = ? AND t.type = 'transfer' AND t.date <= ?)
       GROUP BY month`,
      [currency, upTo, currency, upTo]
    );
    // Without older money, or anything moved into savings, every month pays for its own.
    if (!olderMinor || !saved.some((r) => r.total > 0))
      return { olderMinor, used: new Map<string, number>() };
    // By day first: the date index holds every column asked for in that order, so a long ledger is summed in one pass
    // without sorting it. (The pluses keep SQLite on that index.)
    const kept = await db.getAllAsync<{ month: string; total: number }>(
      `SELECT substr(date, 1, 7) AS month, SUM(net) AS total FROM (
         SELECT t.date, SUM(CASE WHEN t.type = 'expense' THEN -t.amount_minor ELSE t.amount_minor END) AS net
         FROM transactions t
         WHERE t.type IN ('income', 'expense') AND +t.date <= ?
           AND +t.account_id IN (SELECT id FROM accounts WHERE currency = ?)${
             excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''
           }
         GROUP BY t.date)
       GROUP BY month`,
      [upTo, currency]
    );
    const months = new Map<string, MonthMoney>();
    const at = (month: string) => {
      const row = months.get(month) ?? { month, keptMinor: 0, savedMinor: 0 };
      months.set(month, row);
      return row;
    };
    for (const r of kept) at(r.month).keptMinor = r.total;
    for (const r of saved) at(r.month).savedMinor = r.total;
    const ordered = [...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
    return { olderMinor, used: runOlderMoney(ordered, olderMinor) };
  });
}

/** Older money that went into savings in the months before `before` (the first day of a month). */
export async function getOlderMoneyUsedBefore(before: string, excludeSensitive = false): Promise<number> {
  const { used } = await readOlderMoney(excludeSensitive, cutFor(before));
  const month = before.slice(0, 7);
  return [...used].reduce((sum, [m, minor]) => (m < month ? sum + minor : sum), 0);
}

/** The older money a period of whole months used for savings, and what is left of it afterwards. */
export async function getOlderMoney(range: DateRange, excludeSensitive = false): Promise<OlderMoney> {
  const { olderMinor, used } = await readOlderMoney(excludeSensitive, cutFor(range.start));
  const [from, to] = [range.start.slice(0, 7), range.end.slice(0, 7)];
  let usedMinor = 0;
  let leftMinor = olderMinor;
  for (const [month, minor] of used) {
    if (month > to) continue;
    leftMinor -= minor;
    if (month >= from) usedMinor += minor;
  }
  return { usedMinor, leftMinor };
}
