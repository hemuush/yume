import { haptics } from '@/lib/haptics';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import { SheetTabs } from '@/components/SheetTabs';
import { PrimaryButton } from '@/components/PrimaryButton';
import { PrivateAmountField } from '@/components/PrivateAmountField';
import { DateField } from '@/components/DateField';
import { FormError } from '@/components/FormError';
import { changeNextOccurrence, undoOccurrenceChange } from '@/db/recurringOccurrence';
import { useUndoToast } from '@/components/UndoToast';
import type { RecurringRule } from '@/types';
import { modalFooterStyles as f } from '@/constants/theme';
import { addDaysToIsoDate, dayOfIsoDate, toLocalIsoDate } from '@/lib/date';
import { advanceDate } from '@/lib/recurrence';
import { inputMinor } from '@/lib/money';
import { errorMessage } from '@/lib/errorMessage';
import { styles } from './recurring.styles';
import { useSaveOnce } from '@/hooks/useSaveOnce';

/** Changes, records or skips the next run of a scheduled entry, leaving the ones after it alone. */
export function NextOccurrenceSheet({
  rule,
  onClose,
  onSaved,
  sensitive = false,
  initialAction = 'change',
  backLabel = 'Back to scheduled entry',
}: {
  rule: RecurringRule;
  onClose: () => void;
  onSaved: () => void;
  /** Its amount is one "Hide amounts" hides. */
  sensitive?: boolean;
  /** The tab it opens on: a due row's Record opens straight on recording. */
  initialAction?: 'change' | 'confirm' | 'skip';
  backLabel?: string;
}) {
  const [action, setAction] = useState<'change' | 'confirm' | 'skip'>(initialAction);
  const [amount, setAmount] = useState(String((rule.nextAmountMinor ?? rule.amountMinor) / 100));
  const [due, setDue] = useState(rule.nextRunDate);
  const [paid, setPaid] = useState(toLocalIsoDate(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { show: showUndo } = useUndoToast();
  const save = useSaveOnce(async () => {
    setBusy(true);
    setError('');
    try {
      const undo = await changeNextOccurrence(
        rule.id,
        rule.nextRunDate,
        action === 'skip'
          ? { kind: 'skip' }
          : {
              kind: action,
              date: action === 'confirm' ? paid : due,
              amountMinor:
                amount === String((rule.nextAmountMinor ?? rule.amountMinor) / 100)
                  ? (rule.nextAmountMinor ?? rule.amountMinor)
                  : inputMinor(amount),
            }
      );
      haptics.confirm();
      onSaved();
      if (action !== 'change')
        // The page behind reloads by itself after an undo (UndoToast says the data changed).
        showUndo(
          action === 'skip' ? 'Skipped' : rule.type === 'income' ? 'Income recorded' : 'Payment recorded',
          () => undoOccurrenceChange(undo)
        );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  });
  // It can wait only until the run after it, or the entry's end.
  const scheduled = rule.scheduledDate ?? rule.nextRunDate;
  const following = advanceDate(
    scheduled,
    rule.frequency,
    rule.intervalCount,
    rule.anchorDay ?? dayOfIsoDate(scheduled)
  );
  const beforeFollowing = addDaysToIsoDate(following, -1);
  const latest = rule.endDate && rule.endDate < beforeFollowing ? rule.endDate : beforeFollowing;
  return (
    <ModalSheet
      visible
      title="Next one only"
      backLabel={backLabel}
      onClose={onClose}
      dismissible={!busy}
      footer={
        <View style={f.footerCol}>
          <FormError message={error} />
          <PrimaryButton
            loading={busy}
            disabled={busy}
            title={
              busy
                ? 'Saving…'
                : action === 'skip'
                  ? 'Skip it'
                  : action === 'confirm'
                    ? rule.type === 'income'
                      ? 'Record income'
                      : 'Record payment'
                    : 'Save changes'
            }
            onPress={save}
          />
        </View>
      }
    >
      <SheetTabs
        options={[
          { label: 'Change', value: 'change' },
          { label: 'Record', value: 'confirm' },
          { label: 'Skip', value: 'skip' },
        ]}
        value={action}
        onChange={(next) => {
          setError('');
          setAction(next);
        }}
      />
      <Text style={[styles.hint, styles.hintUnderTabs]}>
        {action === 'skip'
          ? 'Nothing is recorded. The schedule carries on after it.'
          : action === 'confirm'
            ? 'Recorded once, then the schedule moves on.'
            : 'Later ones keep the usual amount and dates.'}
      </Text>
      {action !== 'skip' && (
        <>
          <PrivateAmountField
            sensitive={sensitive}
            label={action === 'confirm' ? 'Actual amount' : 'Amount'}
            value={amount}
            onChangeText={setAmount}
          />
          <DateField
            label={action === 'confirm' ? (rule.type === 'income' ? 'Received on' : 'Paid on') : 'Due on'}
            value={action === 'confirm' ? paid : due}
            onChange={action === 'confirm' ? setPaid : setDue}
            minDate={action === 'change' ? rule.nextRunDate : undefined}
            maxDate={action === 'confirm' ? toLocalIsoDate(new Date()) : latest}
          />
        </>
      )}
    </ModalSheet>
  );
}
