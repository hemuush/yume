import { useCallback, useEffect, useMemo, useState } from 'react';
import { listTransactions } from '@/db/ledger';
import { getCachedCurrency } from '@/db/settings';
import { errorMessage } from '@/lib/errorMessage';
import { isSavingsEntry } from '@/lib/privateSummary';
import type { Category, Transaction } from '@/types';

// Dates are committed taps. Read only when the sheet opens, ignoring late responses.
export function useDayEntries({
  iso,
  hideAmounts,
  catById,
  savingsIds,
  version = 0,
  enabled = true,
}: {
  iso: string;
  hideAmounts: boolean;
  catById: ReadonlyMap<string, Category>;
  savingsIds: ReadonlySet<string>;
  version?: number;
  enabled?: boolean;
}) {
  const currency = getCachedCurrency();
  const requestKey = `${iso}|${currency}|${version}`;
  const [data, setData] = useState<{ key: string; txs: Transaction[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retries, setRetries] = useState(0);
  useEffect(() => {
    setError(null);
    if (!enabled) return;
    let active = true;
    void listTransactions({ fromDate: iso, toDate: iso, currency })
      .then((txs) => {
        if (active) setData({ key: requestKey, txs });
      })
      .catch((e: unknown) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [enabled, iso, currency, requestKey, retries]);
  const retry = useCallback(() => setRetries((n) => n + 1), []);
  const entries = enabled && data?.key === requestKey ? data.txs : null;
  const txs = useMemo(
    () =>
      entries && hideAmounts ? entries.filter((tx) => !isSavingsEntry(tx, catById, savingsIds)) : entries,
    [entries, hideAmounts, catById, savingsIds]
  );
  return {
    /** The day's entries, or null while they are read (and for any other day than `iso`). */
    txs,
    error,
    retry,
  };
}
