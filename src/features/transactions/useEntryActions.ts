import { useState } from 'react';
import { showAlert } from '@/components/AppDialog';
import { useUndoToast } from '@/components/UndoToast';
import { createTransaction, deleteTransaction, restoreTransaction } from '@/db/ledger';
import { unsettleOccurrence } from '@/db/dueRule';
import { undoInstallmentPayment } from '@/db/loans';
import { restoreLedgerEntry, undoPersonTransaction } from '@/db/people';
import { undoRefundReceipt } from '@/db/refundTracking';
import { deleteSplit, restoreSplit } from '@/db/splits';
import { trackedSource, valueKeptNotice } from '@/features/investments/trackedSource';
import { askIfScheduled } from '@/features/recurring/askIfScheduled';
import { askKeepDue } from '@/features/recurring/askKeepDue';
import { pushOnce } from '@/lib/pushOnce';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { toLocalIsoDate } from '@/lib/date';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import type { Transaction } from '@/types';

/** Everything Entry details can do to the entry it shows. One runs at a time, and `busy` says that one is. */
export function useEntryActions(tx: Transaction | null, onChanged: () => void) {
  const { show: showUndo } = useUndoToast();
  const [busy, setBusy] = useState(false);
  const run = useSaveOnce(async (failed: string, action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      showAlert(failed, errorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  /** Asks first, then takes back what recorded this entry. */
  const confirmUndo = (title: string, detail: string, button: string, undo: () => Promise<void>) =>
    showAlert(title, detail, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: button,
        style: 'destructive',
        onPress: () =>
          void run('Couldn’t undo', async () => {
            await undo();
            onChanged();
          }),
      },
    ]);

  const remove = (keepDue = false) =>
    run('Couldn’t delete', async () => {
      if (!tx) return;
      if (tx.splitId) {
        const snapshots = await deleteSplit(tx.splitId);
        haptics.warn();
        onChanged();
        showUndo('Split moved to Recently deleted', async () => {
          await restoreSplit(snapshots);
          onChanged();
        });
        return;
      }
      const notice = await valueKeptNotice(tx);
      const snapshot = keepDue ? await deleteTransaction(tx.id, { keepDue }) : await deleteTransaction(tx.id);
      haptics.warn();
      if (keepDue) emitTransactionsChanged();
      onChanged();
      showUndo(notice ?? 'Moved to Recently deleted', async () => {
        await restoreTransaction(snapshot);
        onChanged();
      });
    });

  return {
    busy,
    /** Saves the same entry for today, with an undo, like Repeat on Add. */
    logAgainToday: () =>
      run('Couldn’t log it', async () => {
        if (!tx) return;
        // Taking money out of an investment asks what is left of it, so it goes through Add.
        if (await trackedSource(tx)) {
          onChanged();
          pushOnce({
            pathname: '/add-transaction',
            params: {
              type: 'transfer',
              accountId: tx.accountId,
              toAccountId: tx.toAccountId ?? undefined,
              amount: String(tx.amountMinor),
              ...(tx.note ? { note: tx.note } : {}),
            },
          });
          return;
        }
        const entry = {
          type: tx.type,
          accountId: tx.accountId,
          toAccountId: tx.toAccountId,
          categoryId: tx.categoryId,
          amountMinor: tx.amountMinor,
          date: toLocalIsoDate(new Date()),
          note: tx.note,
          // A refund logged again is still a refund, not ordinary income.
          isRefund: tx.isRefund,
          paymentMode: tx.paymentMode,
        };
        const due = await askIfScheduled(entry);
        if (due === 'cancelled') return;
        const again = await createTransaction({ ...entry, ...(due ? { settles: due } : {}) });
        haptics.confirm();
        emitTransactionsChanged();
        onChanged();
        showUndo('Logged again for today', async () => {
          await deleteTransaction(again.id, { keep: false });
          if (due) await unsettleOccurrence(due);
          emitTransactionsChanged();
          onChanged();
        });
      }),
    /** Moves the entry to Recently deleted, with an undo. A split is one payment: its parts go, and come back, together. */
    remove: () => remove(),
    /** For an entry a schedule recorded, asks about that run and deletes on the answer. False when there is nothing to ask. */
    askScheduledDelete: async () => {
      if (!tx?.ruleId || tx.splitId) return false;
      const choice = await askKeepDue(tx.id);
      if (choice === null) return false;
      if (choice !== 'cancelled') await remove(choice === 'keep');
      return true;
    },
    undoLoanPayment: (loanPaymentId: string) =>
      confirmUndo(
        'Undo this EMI payment?',
        'The EMI goes back to pending and the loan’s balance is restored. You can then record it again.',
        'Undo payment',
        () => undoInstallmentPayment(loanPaymentId)
      ),
    undoPersonEntry: () => {
      if (!tx) return;
      confirmUndo(
        'Undo this entry?',
        'This removes both the account entry and the Friends & family entry it created. You can put it back right after.',
        'Undo entry',
        async () => {
          const removed = await undoPersonTransaction(tx.id);
          haptics.warn();
          // The same way back as deleting it from the friend's history.
          showUndo('Removed the Friends & family entry', async () => {
            await restoreLedgerEntry(removed);
            onChanged();
          });
        }
      );
    },
    undoRefund: (receiptId: string) =>
      confirmUndo(
        'Undo this refund receipt?',
        'A refund recorded here is removed. One you linked stays, without its link.',
        'Undo',
        async () => {
          await undoRefundReceipt(receiptId);
          emitTransactionsChanged();
        }
      ),
  };
}
