import { useCallback, useEffect, useState } from 'react';
import { listAccounts, listTransactions } from '@/db/ledger';
import { getCachedCurrency } from '@/db/currencyCache';
import { errorMessage } from '@/lib/errorMessage';
import type { Account, DateRange, Transaction } from '@/types';

/** A category's spending and refunds in a period, newest first, read when its block opens. Late answers are dropped. */
export function useCategoryEntries(categoryId: string | null, range: DateRange, version: number) {
  const currency = getCachedCurrency();
  const { start, end } = range;
  const scope = `${categoryId}|${start}|${end}|${currency}`;
  const [data, setData] = useState<{ scope: string; entries: Transaction[]; accounts: Account[] } | null>(
    null
  );
  const [failed, setFailed] = useState<{ scope: string; message: string } | null>(null);
  const [retries, setRetries] = useState(0);
  useEffect(() => {
    if (!categoryId) return;
    let live = true;
    setFailed(null);
    Promise.all([
      listTransactions({
        currency,
        categoryId,
        includeSubcategories: true,
        spendingOnly: true,
        fromDate: start,
        toDate: end,
      }),
      listAccounts(true),
    ])
      .then(([entries, accounts]) => live && setData({ scope, entries, accounts }))
      .catch((e: unknown) => live && setFailed({ scope, message: errorMessage(e) }));
    return () => {
      live = false;
    };
  }, [categoryId, start, end, currency, scope, version, retries]);
  const retry = useCallback(() => setRetries((n) => n + 1), []);
  // What a reload replaces stays on screen until the new entries arrive.
  const own = data?.scope === scope ? data : null;
  return {
    entries: own?.entries ?? null,
    accounts: own?.accounts ?? [],
    error: failed?.scope === scope ? failed.message : null,
    retry,
  };
}
