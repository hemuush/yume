import { getDb } from './client';

/** What an entry dated after today will do to an account on its day. Balances leave it out until then. */
export interface LaterEntry {
  accountId: string;
  /** YYYY-MM-DD. */
  date: string;
  /** Added to the account; negative when it goes out. */
  amountMinor: number;
}

/** Entries dated after `today`, summed by account and day. */
export async function listLaterEntries(today: string): Promise<LaterEntry[]> {
  const db = await getDb();
  return db.getAllAsync<LaterEntry>(
    `SELECT accountId, date, SUM(amount) AS amountMinor FROM (
       SELECT account_id AS accountId, date,
         CASE WHEN type = 'income' THEN amount_minor ELSE -amount_minor END AS amount
       FROM transactions WHERE date > ?
       UNION ALL
       SELECT to_account_id, date, amount_minor FROM transactions WHERE date > ? AND to_account_id IS NOT NULL)
     GROUP BY accountId, date`,
    [today, today]
  );
}
