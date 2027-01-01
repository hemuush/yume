import { deleteTransaction, restoreTransaction } from '@/db/ledger';
import { deleteSplit, restoreSplit } from '@/db/splits';
import { Transaction } from '@/types';
import { valueKeptNotice } from '@/features/investments/trackedSource';
import { showAlert } from '@/components/AppDialog';
import { askKeepDue } from '@/features/recurring/askKeepDue';
import { haptics } from '@/lib/haptics';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { errorMessage } from '@/lib/errorMessage';

/**
 * Asks before deleting the entry being edited, then deletes it (a whole split payment, if it is one), goes
 * back and offers Undo. `splitParts` is how many parts the split has, for the message.
 */
export function confirmDeleteEntry({
  editing,
  splitParts,
  showUndo,
  onStart,
  onDeleted,
  onError,
}: {
  editing: Transaction;
  splitParts: number;
  showUndo: (message: string, onUndo: () => Promise<void>) => void;
  /** Acquires the same lock as Save; a stale confirmation must not mutate. */
  onStart: () => boolean;
  /** Returns false when the owning screen has already closed. */
  onDeleted: () => boolean;
  onError: (message: string) => void;
}) {
  const splitId = editing.splitId;
  if (splitId) {
    showAlert(
      'Delete this split payment?',
      `All ${splitParts} parts move to Recently deleted for 30 days. Account balances update right away.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!onStart()) return;
            let snapshots;
            try {
              snapshots = await deleteSplit(splitId);
            } catch (e) {
              onError(errorMessage(e));
              return;
            }
            emitTransactionsChanged();
            if (!onDeleted()) return;
            haptics.warn();
            showUndo('Split moved to Recently deleted', async () => {
              await restoreSplit(snapshots);
              emitTransactionsChanged();
            });
          },
        },
      ]
    );
    return;
  }
  const remove = async (keepDue: boolean) => {
    if (!onStart()) return;
    const notice = await valueKeptNotice(editing);
    let snapshot;
    try {
      snapshot = keepDue
        ? await deleteTransaction(editing.id, { keepDue })
        : await deleteTransaction(editing.id);
    } catch (e) {
      onError(errorMessage(e));
      return;
    }
    emitTransactionsChanged();
    if (!onDeleted()) return;
    haptics.warn();
    showUndo(notice ?? 'Moved to Recently deleted', async () => {
      await restoreTransaction(snapshot);
      emitTransactionsChanged();
    });
  };
  const confirm = () =>
    showAlert(
      'Delete this entry?',
      'It moves to Recently deleted for 30 days. Account balances update right away.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => remove(false) },
      ]
    );
  if (!editing.ruleId) {
    confirm();
    return;
  }
  void askKeepDue(editing.id).then((choice) => {
    if (choice === null) confirm();
    else if (choice !== 'cancelled') void remove(choice === 'keep');
  });
}
