import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { applyRateChange } from '@/db/loans';
import { calculateEmi } from '@/lib/loan';
import { formatMoney } from '@/lib/money';
import { Loan, LoanPayment } from '@/types';
import { AmountField } from '@/components/AmountField';
import { SheetTabs } from '@/components/SheetTabs';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalSheet } from '@/components/ModalSheet';
import { modalFooterStyles as f } from '@/constants/theme';
import { toLocalIsoDate } from '@/lib/date';
import { DateField } from '@/components/DateField';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { styles } from './loans.styles';
import { errorMessage } from '@/lib/errorMessage';
import { rateProblem } from '@/lib/loanLimits';
import { plural } from '@/lib/plural';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import { pastDueBefore, recordAllTitle, recordFirstMessage } from './installmentStatus';

const RATE_CHANGE_MODES: { label: string; value: 'keepEmi' | 'keepTenure' }[] = [
  { label: 'Keep EMI', value: 'keepEmi' },
  { label: 'Keep tenure', value: 'keepTenure' },
];

export function RateChangeModal({
  loan,
  remainingMonths,
  unpaid = [],
  onRecordEmi,
  onRecordAll,
  onAddAccount,
  onClose,
  backLabel,
  onDone,
}: {
  loan: Loan;
  remainingMonths: number;
  /** The unpaid EMIs, soonest first: the new rate starts with the first one due on or after the date. */
  unpaid?: LoanPayment[];
  /** Opens the next EMI to record, when past ones have to be recorded first. */
  onRecordEmi?: () => void;
  /** Records all of these together, when there is more than one. */
  onRecordAll?: (missing: LoanPayment[]) => void;
  /** With no account to record them in, that comes first. */
  onAddAccount?: () => void;
  onClose: () => void;
  backLabel?: string;
  onDone: () => void;
}) {
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [newRate, setNewRate] = useState((loan.interestRateAnnualBp / 100).toString());
  // Lenders offer both: change the EMI and keep the payoff date, or keep the EMI and let the tenure
  // shrink/stretch.
  const [mode, setMode] = useState<'keepEmi' | 'keepTenure'>('keepEmi');
  // The effective date can be earlier than today: a floating-rate reset the bank applied statements ago,
  // entered now, needs a place to record when it really took effect.
  const [effectiveDate, setEffectiveDate] = useState(() => toLocalIsoDate(new Date()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'rate'>(error, setError);

  const missing = pastDueBefore(unpaid, effectiveDate, toLocalIsoDate(new Date()));
  const record =
    missing.length > 1 && onRecordAll
      ? {
          title: recordAllTitle(missing.length, loan.direction === 'lent'),
          onPress: () => onRecordAll(missing),
        }
      : onRecordEmi
        ? { title: 'Record EMI', onPress: onRecordEmi }
        : onAddAccount
          ? { title: 'Add an account', onPress: onAddAccount }
          : null;
  const firstChanged = unpaid.find((p) => p.dueDate >= effectiveDate);
  const rateBp = Math.round(Number(newRate || '0') * 100);
  const previewNewEmi =
    mode === 'keepTenure' &&
    newRate.trim() && // a blank rate is not 0%
    Number.isFinite(rateBp) &&
    rateBp >= 0 &&
    !rateProblem(rateBp) &&
    remainingMonths > 0
      ? calculateEmi(loan.outstandingPrincipalMinor, rateBp, remainingMonths)
      : null;

  const submit = () =>
    runAction(async () => {
      setError(null);
      if (missing.length) {
        setError(recordFirstMessage(missing, 'A new rate'));
        return;
      }
      if (!newRate.trim() || !Number.isFinite(rateBp) || rateBp < 0) {
        problem.fail('rate', 'Enter a valid interest rate');
        return;
      }
      const tooHigh = rateProblem(rateBp);
      if (tooHigh) {
        problem.fail('rate', tooHigh);
        return;
      }
      if (rateBp === loan.interestRateAnnualBp) {
        problem.fail('rate', 'That is the rate it has now');
        return;
      }
      setSaving(true);
      try {
        await applyRateChange(loan.id, { newAnnualRateBp: rateBp, effectiveDate, mode });
        onDone();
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
      title="Update interest rate"
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : 'Update rate'}
            onPress={submit}
            disabled={saving}
          />
        </View>
      }
    >
      <Text style={styles.cardSub}>Current rate: {(loan.interestRateAnnualBp / 100).toFixed(2)}%</Text>
      <AmountField
        label="New rate (% a year)"
        error={problem.at('rate')}
        value={newRate}
        onChangeText={setNewRate}
        placeholder="e.g. 9.75"
      />
      <DateField
        label="Effective from"
        value={effectiveDate}
        onChange={(date) => {
          setEffectiveDate(date);
          // What was wrong may have been the date.
          setError(null);
        }}
        minDate={loan.startDate}
        maxDate={toLocalIsoDate(new Date())}
        pastFacing
      />
      {missing.length > 0 ? (
        <View style={styles.loadError}>
          <Text style={styles.errorText}>{recordFirstMessage(missing, 'A new rate')}</Text>
          {record && (
            <PrimaryButton title={record.title} compact variant="secondary" onPress={record.onPress} />
          )}
        </View>
      ) : (
        firstChanged && (
          <Text style={styles.hintText}>
            The new rate starts with the EMI due {dayMonthMaybeYear(firstChanged.dueDate)}. EMIs already
            recorded stay as they are.
          </Text>
        )
      )}
      <SheetTabs options={RATE_CHANGE_MODES} value={mode} onChange={setMode} />
      {mode === 'keepEmi' ? (
        <Text style={styles.hintText}>
          EMI stays {formatMoney(loan.emiAmountMinor)}. The loan ends sooner or later instead.
        </Text>
      ) : (
        <Text style={styles.hintText}>
          {plural(remainingMonths, 'EMI')} left, as now.
          {previewNewEmi != null ? ` New EMI would be ${formatMoney(previewNewEmi)}.` : ''}
        </Text>
      )}
    </ModalSheet>
  );
}
