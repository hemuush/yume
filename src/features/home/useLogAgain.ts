import { useCallback, useRef } from 'react';

import { useUndoToast } from '@/components/UndoToast';
import { showAlert } from '@/components/AppDialog';
import { createTransaction, deleteTransaction, RepeatEntry } from '@/db/ledger';
import { categoryPath, categorySentence } from '@/lib/categoryLabel';
import { toLocalIsoDate } from '@/lib/date';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';

/**
 * Label like "Metro · ₹150": the note if present, else the category; a subcategory names its parent
 * ("Food & Dining › Zomato · ₹150", or "Dinner (Food & Dining) · ₹150" with a note).
 */
export function repeatEntryLabel(entry: RepeatEntry, hideAmounts = false): string {
  return `${repeatEntryWhat(entry)} · ${formatMaskableMoney(entry.amountMinor, { currency: entry.accountCurrency, masked: hideAmounts && entry.isSensitive })}`;
}

/** The "what" half of the label: the note, else the category path. */
export function repeatEntryWhat(entry: RepeatEntry): string {
  const note = entry.note.trim();
  return note ? categorySentence(note, entry.parentName) : categoryPath(entry.categoryName, entry.parentName);
}

/**
 * Saves a usual entry again for today, then offers Undo (deleting exactly that entry). Home and Activity are told to
 * refresh both times. A second tap while one is saving does nothing, so a double tap can't log it twice. Shared by
 * the + long-press "Log again" sheet and Home's row of usual entries.
 */
export function useLogAgain(onLogged?: () => void) {
  const { show: showUndo } = useUndoToast();
  const { hideAmounts } = usePrivacy();
  const saving = useRef(false);

  return useCallback(
    async (entry: RepeatEntry) => {
      if (saving.current) return;
      saving.current = true;
      try {
        const tx = await createTransaction({
          type: entry.type,
          accountId: entry.accountId,
          categoryId: entry.categoryId,
          amountMinor: entry.amountMinor,
          date: toLocalIsoDate(new Date()),
          note: entry.note,
        });
        haptics.confirm();
        emitTransactionsChanged();
        onLogged?.();
        showUndo(`Logged ${repeatEntryLabel(entry, hideAmounts)}`, async () => {
          try {
            await deleteTransaction(tx.id, { keep: false });
            emitTransactionsChanged();
          } catch (e) {
            showAlert('Couldn’t undo', errorMessage(e));
          }
        });
      } catch (e) {
        showAlert('Couldn’t log it', errorMessage(e));
      } finally {
        saving.current = false;
      }
    },
    [hideAmounts, onLogged, showUndo]
  );
}
