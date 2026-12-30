import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { FormError } from '@/components/FormError';
import { FormInput } from '@/components/FormInput';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Text } from '@/components/Text';
import { modalFooterStyles as f } from '@/constants/theme';
import { correctLoan, previewLoanCorrection, type LoanCorrection } from '@/db/loans';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { shortMonthYear } from '@/lib/dateLabels';
import { errorMessage } from '@/lib/errorMessage';
import { toMajor, toMinor, toWholeMinor } from '@/lib/money';
import { plural } from '@/lib/plural';
import type { Loan } from '@/types';
import { styles } from './loans.styles';

/**
 * Puts a loan right by the bank's statement: its name, the EMI and what is still owed. New figures rebuild the unpaid
 * EMIs only. A closed loan has just its name to edit.
 */
export function EditLoanModal({
  loan,
  dueCount = 0,
  onClose,
  backLabel,
  onDone,
}: {
  loan: Loan;
  /** EMIs already due and not recorded: the bank's balance has them taken off, Yume's has not. */
  dueCount?: number;
  onClose: () => void;
  backLabel?: string;
  /** Saved, with what its Undo needs. */
  onDone: (edit: LoanCorrection) => void;
}) {
  const lent = loan.direction === 'lent';
  const closed = loan.status === 'closed';
  const emiText = String(toMajor(loan.emiAmountMinor));
  const owedText = String(toMajor(loan.outstandingPrincipalMinor));
  const [name, setName] = useState(loan.counterparty);
  const [emi, setEmi] = useState(emiText);
  const [owed, setOwed] = useState(owedText);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Untouched fields keep the exact stored figure. A bank debits a whole-rupee EMI; its statement gives paise owed.
  const emiMinor = emi === emiText ? loan.emiAmountMinor : toWholeMinor(parseFloat(emi || '0'));
  const outstandingMinor =
    owed === owedText ? loan.outstandingPrincipalMinor : toMinor(parseFloat(owed || '0'));
  const changed = emiMinor !== loan.emiAmountMinor || outstandingMinor !== loan.outstandingPrincipalMinor;

  // What the new figures mean, from the same plan the save uses. Debounced; a slower earlier answer is dropped.
  const [preview, setPreview] = useState<{ remainingCount: number; payoffDate: string } | null>(null);
  // Worked out, and the EMI never clears the balance: said while typing, as a prepayment does, not only on Save.
  const [neverClears, setNeverClears] = useState(false);
  const usable = changed && emiMinor > 0 && outstandingMinor > 0;
  useEffect(() => {
    setPreview(null);
    setNeverClears(false);
    if (!usable) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      previewLoanCorrection(loan.id, { emiMinor, outstandingMinor })
        .then((p) => {
          if (cancelled) return;
          setPreview(p);
          setNeverClears(p === null);
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [usable, emiMinor, outstandingMinor, loan.id]);

  const submit = useSaveOnce(async () => {
    setError(null);
    setSaving(true);
    try {
      onDone(await correctLoan(loan.id, { counterparty: name, emiMinor, outstandingMinor }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  });

  return (
    <ModalSheet
      backLabel={backLabel}
      dismissible={!saving}
      visible
      onClose={onClose}
      variant="center"
      title="Edit loan"
      footer={
        <View style={f.footerCol}>
          <FormError message={error} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : 'Save'}
            onPress={submit}
            disabled={saving || (!changed && name.trim() === loan.counterparty)}
          />
        </View>
      }
    >
      <FormInput
        label={lent ? 'Borrower' : 'Lender'}
        value={name}
        onChangeText={setName}
        maxLength={80}
        placeholder="e.g. HDFC Home Loan"
      />
      {!closed && (
        <>
          <AmountField
            label={lent ? 'EMI you receive' : 'EMI, as per the bank'}
            value={emi}
            onChangeText={setEmi}
            placeholder="0"
          />
          <AmountField
            label={lent ? 'Still owed to you' : 'Balance left, as per the bank'}
            value={owed}
            onChangeText={setOwed}
            placeholder="0"
          />
          {neverClears && (
            <Text style={styles.errorText}>
              This EMI wouldn’t cover the interest on that balance. Check both figures.
            </Text>
          )}
          {dueCount > 0 && (
            <Text style={styles.hintText}>
              {plural(dueCount, 'EMI')} already due {dueCount === 1 ? 'isn’t' : 'aren’t'} recorded yet. If the
              bank has already counted {dueCount === 1 ? 'it' : 'them'}, record{' '}
              {dueCount === 1 ? 'it' : 'them'} first.
            </Text>
          )}
          <Text style={styles.hintText}>
            {preview
              ? `${plural(preview.remainingCount, 'EMI')} left then, the last in ${shortMonthYear(preview.payoffDate)}. `
              : ''}
            Only unpaid EMIs change. Paid ones and your accounts stay as they are.
          </Text>
        </>
      )}
    </ModalSheet>
  );
}
