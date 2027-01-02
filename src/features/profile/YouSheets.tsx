import { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { listCategories } from '@/db/ledger';
import { HomeSheets } from '@/features/home/HomeSheets';
import type { HomeSheets as HomeSheetsStore } from '@/features/home/homeSheetsStore';
import { CURRENT_PERIOD } from '@/lib/period';
import type { Account, Category } from '@/types';

/**
 * The sheets the You page opens, the same ones Home does: an account's summary (which hands over to its edit form) and
 * the new-account form. Which is open lives in `sheets`, so the page behind does not redraw when one opens or closes.
 */
export const YouSheets = memo(function YouSheets({
  sheets,
  accounts,
  archivedAccounts,
  reload,
}: {
  sheets: HomeSheetsStore;
  accounts: Account[];
  archivedAccounts: Account[];
  /** Reloads the page in place after something was saved. */
  reload: () => Promise<void>;
}) {
  const { account } = useSyncExternalStore(sheets.subscribe, sheets.get);
  // Read only once a summary is asked for: the page itself names no category.
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => {
    if (!account) return;
    let live = true;
    listCategories(true).then(
      (list) => live && setCategories(list),
      // The summary's entries then go without their category names.
      () => {}
    );
    return () => {
      live = false;
    };
  }, [account]);
  return (
    <HomeSheets
      sheets={sheets}
      cursor={CURRENT_PERIOD}
      accounts={accounts}
      historyAccounts={[...accounts, ...archivedAccounts]}
      categories={categories}
      reload={reload}
    />
  );
});
