import { useEffect, useMemo } from 'react';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { defaultCurrencyAccountsOf, onlyDestinationOf, spendableAccountsOf } from '@/lib/account';
import type { useAddEntryState } from '@/features/add/hooks/useAddEntryState';

type Input = {
  state: ReturnType<typeof useAddEntryState>;
};
export function useAddEntryDerived(input: Input) {
  const {
    categories,
    type,
    accounts,
    accountId,
    friendAccountId,
    setRepeatWarning,
    expr,
    toAccountId,
    categoryId,
    date,
  } = input.state;

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense')),
    [categories, type]
  );

  // Savings accounts aren't directly spendable: expense/income/friend entries offer only non-savings
  // accounts, transfers all. createTransaction (src/db/ledger.ts) enforces it too.
  const spendableAccounts = useMemo(() => spendableAccountsOf(accounts), [accounts]);

  // Kept the same between renders: in Friend mode these are the pickable accounts, and the fields below would redraw on
  // every keypress.
  const friendAccounts = useMemo(() => defaultCurrencyAccountsOf(spendableAccounts), [spendableAccounts]);

  const pickableAccounts =
    type === 'transfer' ? accounts : type === 'friend' ? friendAccounts : spendableAccounts;

  const effectiveAccountId =
    accountId && pickableAccounts.some((a) => a.id === accountId)
      ? accountId
      : // Never the account a transfer already goes to.
        ((pickableAccounts.find((a) => type !== 'transfer' || a.id !== toAccountId) ?? pickableAccounts[0])
          ?.id ?? null);

  // With one other account to move money to, the transfer goes there until another is picked.
  const effectiveToAccountId =
    toAccountId ?? (type === 'transfer' ? onlyDestinationOf(accounts, effectiveAccountId) : null);

  const effectiveAccount = accounts.find((a) => a.id === effectiveAccountId);

  const today = toLocalIsoDate(new Date());

  const yesterday = addDaysToIsoDate(today, -1);

  // The amount's currency: the account it's going on (a friend entry's, if cash moved).
  const currency =
    (type === 'friend'
      ? accounts.find((a) => a.id === friendAccountId)?.currency
      : effectiveAccount?.currency) ?? undefined;

  // Any change to what's being entered clears a repeat warning about the old entry.
  useEffect(() => {
    setRepeatWarning(null);
  }, [expr, type, effectiveAccountId, effectiveToAccountId, categoryId, date, setRepeatWarning]);

  return {
    filteredCategories,
    friendAccounts,
    pickableAccounts,
    effectiveAccountId,
    effectiveToAccountId,
    effectiveAccount,
    today,
    yesterday,
    currency,
  };
}
