import { useEffect, useRef, useState } from 'react';

import { openAdd } from '@/lib/openAdd';
import { ActionSheet, ActionSheetItem } from '@/components/ActionSheet';
import { useUndoToast } from '@/components/UndoToast';
import { createTransaction, deleteTransaction, getRepeatEntries, RepeatEntry } from '@/db/ledger';
import { unsettleOccurrence } from '@/db/dueRule';
import { askIfScheduled } from '@/features/recurring/askIfScheduled';
import { formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { categoryPath, categorySentence } from '@/lib/categoryLabel';
import { toLocalIsoDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';

/**
 * Label like "Metro · ₹150": the note if present, else the category; a subcategory names its parent
 * ("Food & Dining › Zomato · ₹150", or "Dinner (Food & Dining) · ₹150" with a note).
 */
export function repeatEntryLabel(entry: RepeatEntry, hideAmounts = false): string {
  const note = entry.note.trim();
  const what = note
    ? categorySentence(note, entry.parentName)
    : categoryPath(entry.categoryName, entry.parentName);
  return `${what} · ${formatMaskableMoney(entry.amountMinor, { currency: entry.accountCurrency, masked: hideAmounts && entry.isSensitive, exact: true })}`;
}

/**
 * + long-press: most repeated hand-logged entries (getRepeatEntries); one tap saves for today, then Undo.
 * Ends with "Open Add" unless opened from Add (`fromAdd`); there `onLogged` fires so Add can close.
 */
export function RepeatEntrySheet({
  visible,
  onClose,
  fromAdd,
  onLogged,
}: {
  visible: boolean;
  onClose: () => void;
  fromAdd?: boolean;
  onLogged?: () => void;
}) {
  const { show: showUndo } = useUndoToast();
  const { hideAmounts } = usePrivacy();
  const [entries, setEntries] = useState<RepeatEntry[] | null>(null);
  // A second tap before the sheet finishes closing must not log it twice.
  const saving = useRef(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    getRepeatEntries()
      .then((list) => {
        if (!cancelled) setEntries(list);
      })
      .catch(() => {
        if (!cancelled) setEntries([]);
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const logAgain = async (entry: RepeatEntry) => {
    if (saving.current) return;
    saving.current = true;
    try {
      const input = {
        type: entry.type,
        accountId: entry.accountId,
        categoryId: entry.categoryId,
        amountMinor: entry.amountMinor,
        date: toLocalIsoDate(new Date()),
        note: entry.note,
      };
      const due = await askIfScheduled(input);
      if (due === 'cancelled') return;
      const tx = await createTransaction({ ...input, ...(due ? { settles: due } : {}) });
      haptics.confirm();
      emitTransactionsChanged();
      onLogged?.();
      showUndo(`Logged ${repeatEntryLabel(entry, hideAmounts)}`, async () => {
        try {
          await deleteTransaction(tx.id, { keep: false });
          if (due) await unsettleOccurrence(due);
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
  };

  const shown = (entries ?? []).filter((entry) => !hideAmounts || !entry.isSensitive);
  const items: ActionSheetItem[] = [
    ...shown.map((entry) => {
      const note = entry.note.trim();
      const path = categoryPath(entry.categoryName, entry.parentName);
      return {
        key: `${entry.type}:${entry.accountId}:${entry.categoryId}:${entry.amountMinor}`,
        label: note || path,
        detail: note ? path : undefined,
        amount: `${entry.type === 'income' ? '+' : ''}${formatMaskableMoney(entry.amountMinor, { currency: entry.accountCurrency, masked: hideAmounts && !!entry.isSensitive, exact: true })}`,
        glyph: { name: entry.categoryIcon, color: entry.categoryColor },
        onPress: () => void logAgain(entry),
      };
    }),
    ...(fromAdd
      ? []
      : [
          {
            key: 'open-add',
            label: 'Open Add screen',
            icon: 'plus' as const,
            onPress: () => void openAdd(),
          },
        ]),
  ];

  return (
    <ActionSheet
      visible={visible}
      onClose={onClose}
      title="Log again"
      subtitle={
        // Nothing is said until the list has been read, so "none yet" never flashes over a list that has some.
        entries == null
          ? undefined
          : shown.length > 0
            ? 'Saved for today'
            : 'Entries you log often will show up here'
      }
      items={items}
    />
  );
}
