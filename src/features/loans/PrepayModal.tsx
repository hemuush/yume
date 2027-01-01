import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { applyPrepayment, previewPrepayment, PrepaymentSummary } from '@/db/loans';
import { toWholeMinor, formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { theme, modalFooterStyles as f } from '@/constants/theme';
import { SECTION_TITLE } from '@/constants/textStyles';
import { Loan, Account } from '@/types';
import { AmountField } from '@/components/AmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Chip } from '@/components/Chip';
import { ModalSheet } from '@/components/ModalSheet';
import { toLocalIsoDate } from '@/lib/date';
import { showAlert } from '@/components/AppDialog';
import { flatSection } from '@/components/screenStyles';
import { styles } from './loans.styles';
import { dayMonthYear, shortMonthYear } from '@/lib/dateLabels';
import { DateField } from '@/components/DateField';
import { errorMessage } from '@/lib/errorMessage';
import { plural } from '@/lib/plural';
import { CompletionCard } from '@/components/CompletionCard';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Jurisdiction-specific tax-on-fee conventions offered as a labelled one-tap fill, never a silent default.
 * Nothing in the charge math assumes them; other currencies get a plain percentage field, no quick-fill.
 */
const TAX_ON_FEE_PRESETS: Record<string, { label: string; percent: number }> = {
  INR: { label: '18% GST', percent: 18 },
};

/** The before-you-confirm version of PrepaymentReveal: the same three numbers, as plain rows. */
function PrepaymentPreview({
  preview,
  lent,
}: {
  preview: PrepaymentSummary & { neverPaysOff: boolean };
  /** A loan you gave: the borrower prepays, and the interest is yours to stop receiving. */
  lent: boolean;
}) {
  if (preview.neverPaysOff) {
    return (
      <Text style={[styles.errorText, previewStyles.warning]}>
        At this amount the current EMI wouldn&rsquo;t cover the interest on what&rsquo;s left. Try a larger
        prepayment.
      </Text>
    );
  }
  const closes = preview.newRemainingCount === 0;
  return (
    <View style={previewStyles.card}>
      <Text style={previewStyles.head} accessibilityRole="header">
        {lent ? 'If they prepay this' : 'If you prepay this'}
      </Text>
      <PreviewRow
        label={lent ? 'Interest you won’t receive' : 'Interest saved'}
        value={formatMoney(preview.interestSavedMinor)}
        strong={!lent}
      />
      <PreviewRow
        label="Loan ends"
        value={closes ? 'Closed' : shortMonthYear(preview.newPayoffDate)}
        was={closes || preview.monthsShaved > 0 ? shortMonthYear(preview.oldPayoffDate) : undefined}
      />
      <PreviewRow label="Fewer EMIs" value={String(preview.monthsShaved)} />
    </View>
  );
}

function PreviewRow({
  label,
  value,
  was,
  strong,
}: {
  label: string;
  value: string;
  was?: string;
  strong?: boolean;
}) {
  return (
    <View
      style={previewStyles.row}
      accessible
      accessibilityLabel={`${label}: ${value}${was ? `, was ${was}` : ''}`}
    >
      <Text style={previewStyles.label}>{label}</Text>
      <Text style={[previewStyles.value, strong && previewStyles.valueStrong]}>
        {was && <Text style={previewStyles.was}>{was} </Text>}
        {value}
      </Text>
    </View>
  );
}

const previewStyles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginTop: 8,
      marginBottom: 6,
      paddingVertical: 12,
      gap: 6,
      ...flatSection(),
    },
    warning: { marginBottom: 12 },
    head: { ...SECTION_TITLE, marginBottom: 2 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
    label: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    value: {
      flexShrink: 1,
      textAlign: 'right',
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    valueStrong: { color: theme.colors.incomeText },
    was: { fontFamily: theme.font.body, color: theme.colors.textMuted, textDecorationLine: 'line-through' },
  })
);

function PrepaymentReveal({ summary, lent }: { summary: PrepaymentSummary; lent: boolean }) {
  const closed = summary.newRemainingCount === 0;
  const detail = closed
    ? lent
      ? 'Fully repaid.'
      : 'Fully paid off.'
    : summary.monthsShaved > 0
      ? `${plural(summary.monthsShaved, 'EMI')} fewer. It now ends in ${shortMonthYear(summary.newPayoffDate)}.`
      : 'The balance is lower. It still ends when it did.';
  return (
    <CompletionCard title={closed ? 'Loan closed' : 'Prepayment saved'} detail={detail}>
      {summary.interestSavedMinor > 0 && (
        <View style={revealStyles.result}>
          <Text style={revealStyles.label}>{lent ? 'Less interest to receive' : 'Interest saved'}</Text>
          <Text style={revealStyles.value}>{formatMoney(summary.interestSavedMinor)}</Text>
        </View>
      )}
      {!closed && summary.monthsShaved > 0 && (
        <Text style={revealStyles.previous}>Was {shortMonthYear(summary.oldPayoffDate)}</Text>
      )}
    </CompletionCard>
  );
}
const revealStyles = themedStyles(() =>
  StyleSheet.create({
    result: { paddingVertical: 12, gap: 6, ...flatSection() },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 22,
      fontVariant: ['tabular-nums'],
      color: theme.colors.incomeText,
    },
    previous: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
  })
);

export function PrepayModal({
  loan,
  account,
  categoryId,
  onClose,
  backLabel,
  onDone,
}: {
  loan: Loan;
  account: Account;
  categoryId: string;
  onClose: () => void;
  backLabel?: string;
  onDone: () => void;
}) {
  const lent = loan.direction === 'lent';
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  // The confirmed write has its own guard: the dialog is answered while the first press may still be settling.
  const runApply = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [amount, setAmount] = useState('');
  // No jurisdiction default is assumed: whether a prepayment charge applies, and how much, depends on the
  // loan agreement and local law, which Yume can't know. Starts blank; the hint below says what to check.
  const [chargePercent, setChargePercent] = useState('');
  const [taxPercent, setTaxPercent] = useState('');
  const todayIso = toLocalIsoDate(new Date());
  const [paidOn, setPaidOn] = useState(todayIso);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'amount' | 'charge'>(error, setError);
  // Set once the prepayment succeeds: swaps the form for a reveal of what it bought (interest saved, months
  // shaved) instead of silently closing, using the comparison `applyPrepayment` already computes.
  const [result, setResult] = useState<PrepaymentSummary | null>(null);

  const amountMinor = toWholeMinor(Number(amount || '0'));
  const chargeBaseMinor = Math.round(amountMinor * (Number(chargePercent || '0') / 100));
  // Rounded to a whole rupee like every other stored amount, so the "Charge +
  // amount = total debited" line the user sees actually adds up.
  const chargeMinor = roundedMinor(
    // Tax on the charge is for a lender's fee you pay; a charge paid to you has no field for it.
    Math.max(
      0,
      chargeBaseMinor + (lent ? 0 : Math.round(chargeBaseMinor * (Number(taxPercent || '0') / 100)))
    )
  );
  const taxPreset = TAX_ON_FEE_PRESETS[account.currency];
  // The balance is shown rounded to a whole rupee, so typing exactly what's shown may sit a few paise above or
  // below the exact balance. Both mean "pay it all off": send the exact balance, so no paise are left behind.
  const payMinor =
    amountMinor === roundedMinor(loan.outstandingPrincipalMinor)
      ? loan.outstandingPrincipalMinor
      : Math.min(amountMinor, loan.outstandingPrincipalMinor);
  const tooMuch = amountMinor > roundedMinor(loan.outstandingPrincipalMinor);

  // What this amount would save, shown before Confirm; same calculation Confirm records (previewPrepayment/
  // planPrepayment) so the reveal can't disagree. Debounced after typing; a slower earlier result is dropped.
  const [preview, setPreview] = useState<(PrepaymentSummary & { neverPaysOff: boolean }) | null>(null);
  useEffect(() => {
    setPreview(null);
    // More than is owed is refused below, so it gets no preview of closing the loan.
    if (!Number.isFinite(amountMinor) || amountMinor <= 0 || tooMuch) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      previewPrepayment(loan.id, payMinor, paidOn)
        .then((p) => {
          if (!cancelled) setPreview(p);
        })
        .catch(() => {
          if (!cancelled) setPreview(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [amountMinor, payMinor, tooMuch, loan.id, paidOn]);

  const submit = () =>
    runAction(async () => {
      setError(null);
      if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
        problem.fail('amount', 'Enter a valid amount');
        return;
      }
      if (tooMuch) {
        problem.fail(
          'amount',
          `Amount can’t exceed the outstanding balance of ${formatMoney(roundedMinor(loan.outstandingPrincipalMinor))}`
        );
        return;
      }
      if (
        ![chargePercent, ...(lent ? [] : [taxPercent])].every(
          (value) => !value.trim() || (Number.isFinite(Number(value)) && Number(value) >= 0)
        )
      ) {
        problem.fail('charge', 'Enter the charge as a percentage, or leave it blank');
        return;
      }
      showAlert(
        lent ? 'Record this prepayment?' : 'Make this prepayment?',
        `${formatMoney(payMinor)} ${lent ? 'received' : 'paid'} on ${dayMonthYear(paidOn)}. You can undo it from the loan’s ⋯ menu while it’s the latest change.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: lent ? 'Record' : 'Apply', onPress: () => void apply() },
        ]
      );
    });

  const apply = () =>
    runApply(async () => {
      setSaving(true);
      try {
        const summary = await applyPrepayment(loan.id, {
          amountMinor: payMinor,
          accountId: account.id,
          categoryId,
          date: paidOn,
          chargeAmountMinor: chargeMinor > 0 ? chargeMinor : undefined,
        });
        setResult(summary);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  if (result) {
    return (
      <ModalSheet
        backLabel={backLabel}
        dismissible={!saving}
        visible
        onClose={onDone}
        title="Payment saved"
        footer={<PrimaryButton title="Done" onPress={onDone} />}
      >
        <PrepaymentReveal summary={result} lent={lent} />
      </ModalSheet>
    );
  }

  return (
    <ModalSheet
      backLabel={backLabel}
      dismissible={!saving}
      visible
      onClose={onClose}
      variant="center"
      title={lent ? 'Record a prepayment' : 'Make a prepayment'}
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : lent ? 'Record prepayment' : 'Apply prepayment'}
            onPress={submit}
            disabled={saving}
          />
        </View>
      }
    >
      <AmountField
        label={lent ? 'Amount they paid' : 'Amount'}
        error={problem.at('amount')}
        value={amount}
        onChangeText={setAmount}
        placeholder="0"
      />
      <Text style={styles.hintText}>
        {formatMoney(roundedMinor(loan.outstandingPrincipalMinor))} outstanding. The EMI stays the same and
        the loan ends sooner.
      </Text>
      {preview && <PrepaymentPreview preview={preview} lent={lent} />}
      <DateField
        label={lent ? 'Received on' : 'Paid on'}
        value={paidOn}
        onChange={setPaidOn}
        // A loan that starts later can still be prepaid today.
        minDate={loan.startDate < todayIso ? loan.startDate : todayIso}
        maxDate={todayIso}
        pastFacing
      />

      <AmountField
        label={lent ? 'Charge they paid you, if any (%)' : 'Prepayment charge, if any (%)'}
        error={problem.at('charge')}
        value={chargePercent}
        onChangeText={setChargePercent}
        placeholder="0"
      />
      <Text style={styles.hintText}>
        {lent ? 'Only if your agreement asks for one.' : 'Your loan agreement says if there is one.'}
      </Text>
      {!lent && Number(chargePercent || '0') > 0 && (
        <>
          <AmountField
            label="Tax on that charge, if any (%)"
            value={taxPercent}
            onChangeText={setTaxPercent}
            placeholder="0"
          />
          {taxPreset && (
            <View style={styles.chipRow}>
              <Chip
                label={taxPreset.label}
                active={taxPercent === String(taxPreset.percent)}
                onPress={() => setTaxPercent(String(taxPreset.percent))}
              />
            </View>
          )}
        </>
      )}
      {chargeMinor > 0 && (
        <Text style={styles.hintText}>
          {lent
            ? `The ${formatMoney(chargeMinor)} charge is recorded as income. ${account.name} receives ${formatMoney(payMinor + chargeMinor)} in all.`
            : `The ${formatMoney(chargeMinor)} charge is recorded as its own expense. ${formatMoney(payMinor + chargeMinor)} leaves ${account.name} in all.`}
        </Text>
      )}
    </ModalSheet>
  );
}
