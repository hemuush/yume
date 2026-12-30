import { getDb } from './client';

/** What corrections added to an account up to `statementDate`, and after it up to `today` (a card's bill needs both). */
export async function getCorrectedMinor(
  accountId: string,
  statementDate: string,
  today: string
): Promise<{ before: number; since: number }> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ before: number | null; since: number | null }>(
    `SELECT SUM(CASE WHEN date <= ? THEN amount_minor ELSE 0 END) AS before,
       SUM(CASE WHEN date > ? AND date <= ? THEN amount_minor ELSE 0 END) AS since
     FROM balance_corrections WHERE account_id = ?`,
    [statementDate, statementDate, today, accountId]
  );
  return { before: row?.before ?? 0, since: row?.since ?? 0 };
}
