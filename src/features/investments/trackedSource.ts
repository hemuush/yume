import { listAccounts } from '@/db/ledger';
import type { Account, Transaction } from '@/types';

/** The investment a transfer took money out of; null for any other entry. */
export async function trackedSource(tx: Transaction): Promise<Account | null> {
  if (tx.type !== 'transfer') return null;
  const accounts = await listAccounts(true);
  return accounts.find((a) => a.id === tx.accountId && a.investment) ?? null;
}

/**
 * What to say when deleting a withdrawal whose investment was given a value on or after it: that value stays, so it may
 * no longer be right. Null when there is nothing to say. Never throws: it must not stop the delete.
 */
export async function valueKeptNotice(tx: Transaction): Promise<string | null> {
  try {
    const source = await trackedSource(tx);
    const valuedAt = source?.investment?.valuedAt;
    return source && valuedAt && valuedAt >= tx.date ? `Deleted. Check what ${source.name} is worth` : null;
  } catch {
    return null;
  }
}
