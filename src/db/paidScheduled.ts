import { getDb } from './client';

/** A scheduled payment or EMI that has been recorded. */
export interface PaidScheduled {
  date: string;
  type: 'expense' | 'income' | 'transfer';
  accountId: string;
  toAccountId: string | null;
  amountMinor: number;
}

/** What schedules and EMIs have recorded from `from` to `to`, in one currency. Entries typed by hand are not here. */
export async function listPaidScheduled(
  from: string,
  to: string,
  currency: string
): Promise<PaidScheduled[]> {
  const db = await getDb();
  return db.getAllAsync<PaidScheduled>(
    `SELECT t.date AS date, t.type AS type, t.account_id AS accountId, t.to_account_id AS toAccountId,
       t.amount_minor AS amountMinor
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.date >= ? AND t.date <= ? AND a.currency = ? AND t.is_refund = 0
       AND (t.rule_id IS NOT NULL OR EXISTS (SELECT 1 FROM loan_payments lp WHERE lp.transaction_id = t.id))`,
    [from, to, currency]
  );
}
