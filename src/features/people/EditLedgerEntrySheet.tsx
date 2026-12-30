import { useState } from 'react';
import { View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { DateField } from '@/components/DateField';
import { FormError } from '@/components/FormError';
import { FormInput } from '@/components/FormInput';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { modalFooterStyles as f } from '@/constants/theme';
import { updateLedgerEntry } from '@/db/people';
import type { RowSnapshot } from '@/db/undoSnapshot';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useToday } from '@/hooks/useToday';
import { errorMessage } from '@/lib/errorMessage';
import { toMajor, toMinor } from '@/lib/money';
import { NOTE_MAX_LENGTH } from '@/lib/textLimits';
import type { PersonLedgerEntry } from '@/types';
import { styles } from './people.styles';

/** Puts one entry of a person's history right: its amount, date and note, on their balance and in the account together. */
export function EditLedgerEntrySheet({
  entry,
  onClose,
  onSaved,
}: {
  entry: PersonLedgerEntry;
  onClose: () => void;
  /** Saved, with the rows as they were, for Undo. */
  onSaved: (before: RowSnapshot[]) => void;
}) {
  const today = useToday();
  const opened = Math.abs(entry.amountMinor);
  const openedText = String(toMajor(opened));
  const [amount, setAmount] = useState(openedText);
  const [note, setNote] = useState(entry.note);
  const [dateIso, setDateIso] = useState(entry.date);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountMinor = amount === openedText ? opened : toMinor(parseFloat(amount || '0'));
  const changed = amountMinor !== opened || note.trim() !== entry.note || dateIso !== entry.date;

  const save = useSaveOnce(async () => {
    setError(null);
    setSaving(true);
    try {
      onSaved(await updateLedgerEntry(entry.id, { amountMinor, date: dateIso, note }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  return (
    <ModalSheet
      visible
      title="Edit entry"
      onClose={onClose}
      dismissible={!saving}
      footer={
        <View style={f.footerCol}>
          <FormError message={error} />
          <PrimaryButton
            title={saving ? 'Saving…' : 'Save changes'}
            loading={saving}
            onPress={save}
            disabled={saving || !changed}
          />
        </View>
      }
    >
      <AmountField label="Amount" value={amount} onChangeText={setAmount} placeholder="0" />
      <FormInput
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        maxLength={NOTE_MAX_LENGTH}
        placeholder="e.g. Dinner split"
      />
      <DateField
        label="Date"
        value={dateIso}
        onChange={setDateIso}
        maxDate={entry.date > today ? entry.date : today}
        pastFacing
      />
      {!!entry.transactionId && (
        <Text style={styles.hintText}>Its entry in Activity and the account balance change with it.</Text>
      )}
    </ModalSheet>
  );
}
