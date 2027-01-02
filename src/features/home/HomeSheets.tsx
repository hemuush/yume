import type { AccountShortfall } from '@/features/plan/accountShortfalls';
import { router } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { AccountSummarySheet } from '@/features/home/AccountSummarySheet';
import { AccountDetailModal } from '@/features/profile/AccountDetailModal';
import { AddAccountModal } from '@/features/profile/AddAccountModal';
import { TransactionDetailModal } from '@/features/transactions/TransactionDetailModal';
import { investHref, withdrawHref } from '@/lib/investRoutes';
import { payCardRoute } from '@/lib/payCard';
import { periodRange, type PeriodCursor } from '@/lib/period';
import type { Account, Category } from '@/types';
import { useHomeSheets, type HomeSheets as HomeSheetsStore } from './homeSheetsStore';

/**
 * The sheets Home opens, and You with it: an account's summary (and the edit form it hands over to), an entry's detail,
 * and the new account form. Which is open lives in `sheets`, so the page itself does not redraw when one opens or
 * closes.
 */
export function HomeSheets({
  shortfalls,
  sheets,
  cursor,
  accounts,
  historyAccounts,
  categories,
  reload,
}: {
  shortfalls?: AccountShortfall[];
  sheets: HomeSheetsStore;
  /** The period Home is browsing: a summary's "See all" opens Activity on it. */
  cursor: PeriodCursor;
  accounts: Account[];
  /** Every account, archived ones too: an entry made on one still names it. */
  historyAccounts: Account[];
  categories: Category[];
  /** Reloads Home in place after something was saved or deleted in a sheet. */
  reload: () => Promise<unknown>;
}) {
  const open = useHomeSheets(sheets);
  return (
    <>
      <AccountSummarySheet
        shortfall={shortfalls?.find((g) => g.accountId === open.account?.id)}
        account={open.account}
        cursor={cursor}
        accounts={accounts}
        historyAccounts={historyAccounts}
        categories={categories}
        onClose={sheets.closeAccount}
        onAdd={(acc) => {
          sheets.closeAccount();
          pushOnce(
            `/add-transaction?type=${acc.type === 'savings' ? 'transfer' : 'expense'}&accountId=${acc.id}`
          );
        }}
        onEdit={sheets.editAccount}
        onChanged={reload}
        onInvest={(acc) => {
          sheets.closeAccount();
          pushOnce(investHref(acc));
        }}
        onWithdraw={(acc) => {
          sheets.closeAccount();
          pushOnce(withdrawHref(acc));
        }}
        onPayBill={(acc, amountMinor) => {
          sheets.closeAccount();
          pushOnce(payCardRoute(acc.id, amountMinor));
        }}
        onAddCharge={(acc, categoryId) => {
          sheets.closeAccount();
          pushOnce(
            `/add-transaction?type=expense&accountId=${acc.id}${categoryId ? `&categoryId=${categoryId}` : ''}`
          );
        }}
        onSeeAll={(acc) => {
          sheets.closeAccount();
          const month =
            cursor.granularity === 'month' ? `&month=${periodRange(cursor).start.slice(0, 7)}` : '';
          router.navigate(`/transactions?account=${acc.id}${month}`);
        }}
      />

      {open.entry && (
        <TransactionDetailModal
          tx={open.entry}
          accounts={historyAccounts}
          categories={categories}
          onClose={sheets.closeEntry}
          onEdit={(tx) => {
            sheets.closeEntry();
            pushOnce({ pathname: '/add-transaction', params: { id: tx.id } });
          }}
          onChanged={() => {
            sheets.closeEntry();
            void reload();
          }}
        />
      )}
      <AccountDetailModal
        account={open.editing}
        onClose={sheets.closeEditing}
        onChanged={async () => {
          sheets.closeEditing();
          await reload();
        }}
      />

      <AddAccountModal
        visible={open.adding}
        onClose={sheets.closeAddAccount}
        onCreated={async () => {
          sheets.closeAddAccount();
          await reload();
        }}
      />
    </>
  );
}
