import { useEffect } from 'react';
import { getLastAccountForCategory } from '@/db/ledger';
import type { useAddEntryEnvironment } from '@/features/add/hooks/useAddEntryEnvironment';
import type { useAddEntryState } from '@/features/add/hooks/useAddEntryState';

type Input = {
  state: ReturnType<typeof useAddEntryState>;
  environment: ReturnType<typeof useAddEntryEnvironment>;
};
/** A new entry's account follows its category (the account that category was last used with) until one is picked by hand. */
export function useCategoryAccount(input: Input): void {
  const { type, categoryId, accounts, accountPickedByHandRef, setAccountId } = input.state;
  const { editingId } = input.environment;

  useEffect(() => {
    if (editingId || accountPickedByHandRef.current || !categoryId) return;
    if (type !== 'expense' && type !== 'income') return;
    let cancelled = false;
    getLastAccountForCategory(categoryId)
      .then((id) => {
        if (cancelled || accountPickedByHandRef.current || !id) return;
        if (accounts.some((a) => a.id === id && a.type !== 'savings')) setAccountId(id);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [categoryId, type, accounts, editingId, accountPickedByHandRef, setAccountId]);
}
