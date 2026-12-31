import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { payInstallment, undoInstallmentPayment } from '@/db/loans';
import { LoanDirection, LoanPayment } from '@/types';
import { DURATIONS } from '@/lib/motionTimings';
import { formatMoneyDisplay, toMinor } from '@/lib/money';
import { AmountField } from '@/components/AmountField';
import { Chip } from '@/components/Chip';
import { SheetLink } from '@/components/SheetActions';
import { assertValidIsoDate, toLocalIsoDate } from '@/lib/date';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { DateField } from '@/components/DateField';
import { useUndoToast } from '@/components/UndoToast';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import { DraftCard } from '@/components/DraftCard';
import { dayMonthYear, weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { styles } from './loans.styles';
import { errorMessage } from '@/lib/errorMessage';
import { showAlert } from '@/components/AppDialog';
import { useFieldError } from '@/hooks/useFieldError';
import { FieldError } from '@/components/FieldError';
import { FormError } from '@/components/FormError';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { noBreak } from '@/lib/keepTogether';
import { asSentence } from '@/lib/sentence';

/**
 * Confirms one outgoing EMI or incoming repayment. The actual movement date defaults to today; the due
 * date stays in the summary. A failed save keeps the chosen date available for retry. Ends with undo.
 */
export function PayInstallmentSheet({
  installment,
  direction = 'borrowed',
  account: usualAccount,
  accounts = [],
  categoryId,
  feeCategoryId = null,
  linkedAccountMissing = false,
  balanceMinor,
  onClose,
  backLabel,
  onPaid,
}: {
  installment: LoanPayment;
  direction?: LoanDirection;
  /** The loan's own account: what this EMI goes on unless another is picked here. */
  account: { id: string; name: string } | null;
  /** The accounts this one EMI can go on instead. */
  accounts?: { id: string; name: string }[];
  categoryId: string | null;
  /** Where a late fee is filed; without it none can be added. */
  feeCategoryId?: string | null;
  /** The loan's own account is archived or gone: say which account pays instead. */
  linkedAccountMissing?: boolean;
  /** What the paying account holds now, to show what it'll hold after (Plan knows it; omitted elsewhere). */
  balanceMinor?: number;
  onClose: () => void;
  backLabel?: string;
  /** After the payment (or its undo) is saved — refresh whatever shows it. */
  onPaid: () => void | Promise<void>;
}) {
  const { show: showUndo } = useUndoToast();
  const reduceMotion = useReduceMotion();
  const lent = direction === 'lent';
  const todayIso = toLocalIsoDate(new Date());
  const early = installment.dueDate > todayIso;
  const [paidDateIso, setPaidDateIso] = useState(todayIso);
  const [accountId, setAccountId] = useState(usualAccount?.id ?? null);
  const account = accounts.find((a) => a.id === accountId) ?? usualAccount;
  const [lateFee, setLateFee] = useState('');
  const [feeOpen, setFeeOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'date' | 'fee'>(error, setError);
  const [busy, setBusy] = useState(false);
  // Read once: Plan reloads (with the EMI already taken off) before the sheet closes.
  const [balanceBefore] = useState(balanceMinor);
  const [done, setDone] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitting = useRef(false);
  const [submittedDate, setSubmittedDate] = useState<string | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  const feeMinor = lateFee.trim() ? toMinor(Number(lateFee)) : 0;

  const pay = async () => {
    if (!account || !categoryId || submitting.current) return;
    setError(null);
    try {
      assertValidIsoDate(paidDateIso);
      if (paidDateIso > toLocalIsoDate(new Date()))
        throw problem.fail('date', 'Pick today or an earlier date');
      if (lateFee.trim() && !(feeMinor > 0))
        throw problem.fail('fee', 'Enter a valid late fee, or leave it blank');
    } catch (e) {
      setError(errorMessage(e));
      return;
    }
    submitting.current = true;
    setSubmittedDate(paidDateIso);
    setBusy(true);
    try {
      await payInstallment(installment.id, {
        accountId: account.id,
        categoryId,
        paidDate: paidDateIso,
        ...(feeMinor > 0 && feeCategoryId
          ? { lateFee: { amountMinor: feeMinor, categoryId: feeCategoryId } }
          : {}),
      });
    } catch (e) {
      if (!mounted.current) return;
      setError(errorMessage(e));
      submitting.current = false;
      setBusy(false);
      return;
    }
    // The payment is saved from here on: nothing below may report it as failed (that invites paying twice).
    emitTransactionsChanged();
    if (!mounted.current) return;
    setDone(true);
    try {
      await onPaid();
    } catch (e) {
      if (mounted.current)
        showAlert(
          'Payment saved, couldn’t refresh',
          `${asSentence(errorMessage(e))} Reopen this screen to see it.`
        );
    }
    // Paying the last EMI closes the loan, and the refresh above can take this sheet with it: Undo is offered anyway.
    showUndo(
      lent
        ? `Recorded EMI #${installment.installmentNumber} received`
        : `Marked EMI #${installment.installmentNumber} paid`,
      async () => {
        try {
          await undoInstallmentPayment(installment.id);
        } catch (e) {
          showAlert('Couldn’t undo', errorMessage(e));
          return;
        }
        emitTransactionsChanged();
        try {
          await onPaid();
        } catch (e) {
          showAlert(
            'Payment undone, couldn’t refresh',
            `${asSentence(errorMessage(e))} Reopen this screen to see it.`
          );
        }
      }
    );
    if (!mounted.current) return;
    // A brief "done" tick before the sheet closes — the payment is already
    // saved; this is only the felt confirmation.
    closeTimer.current = setTimeout(onClose, reduceMotion ? 0 : DURATIONS.done);
  };

  return (
    <ModalSheet
      backLabel={backLabel}
      dismissible={!busy}
      visible
      onClose={onClose}
      variant="center"
      title={
        lent
          ? early
            ? 'Record an early receipt'
            : 'Record repayment'
          : early
            ? 'Pay ahead of schedule?'
            : 'Confirm payment'
      }
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            title={busy ? 'Recording…' : lent ? 'Record receipt' : early ? 'Pay early' : 'Confirm payment'}
            loading={busy && !done}
            done={done}
            doneLabel="Recorded"
            onPress={pay}
            disabled={busy || !account || !categoryId}
          />
        </View>
      }
    >
      <DraftCard
        hue={lent ? theme.colors.secondary : theme.colors.idCoralDeep}
        icon="calendar-check"
        title={`${lent ? 'Into' : 'From'} ${account?.name ?? '—'}`}
        kicker={`EMI #${installment.installmentNumber} · ${noBreak(`due ${weekdayDayMonthMaybeYear(installment.dueDate)}`)}`}
        figure={formatMoneyDisplay(installment.emiAmountMinor)}
        per="this EMI"
        meta={
          account && account.id === usualAccount?.id && balanceBefore != null
            ? `${account.name} after ${lent ? 'receiving' : 'paying'}: ${formatMoneyDisplay(balanceBefore + (lent ? 1 : -1) * (installment.emiAmountMinor + (feeMinor > 0 ? feeMinor : 0)))}`
            : undefined
        }
      />
      {!account && (
        <Text style={styles.hintText}>Add an account first to record payments against this loan.</Text>
      )}
      {account && linkedAccountMissing && account.id === usualAccount?.id && (
        <Text style={styles.hintText}>
          This loan’s own account is unavailable, so this {lent ? 'receives into' : 'pays from'}{' '}
          {account.name}. Change the loan’s account if that’s not right.
        </Text>
      )}
      {early && (
        <Text style={styles.hintText}>
          This pays the EMI itself early. To pay extra off the balance, make a prepayment from the loan.
        </Text>
      )}
      {busy ? (
        <Text style={styles.hintText}>
          {lent ? 'Received on' : 'Paid on'} {dayMonthYear(submittedDate ?? paidDateIso)}
        </Text>
      ) : (
        <>
          <DateField
            label={lent ? 'Received on' : 'Paid on'}
            value={paidDateIso}
            onChange={setPaidDateIso}
            maxDate={todayIso}
            pastFacing
          />
          <FieldError message={problem.at('date')} />
        </>
      )}
      {!busy && accounts.length > 1 && (
        <>
          <Text style={styles.fieldLabel}>{lent ? 'Into, this time' : 'From, this time'}</Text>
          <View style={styles.chipRow}>
            {accounts.map((a) => (
              <Chip
                key={a.id}
                label={a.name}
                active={account?.id === a.id}
                onPress={() => setAccountId(a.id)}
              />
            ))}
          </View>
        </>
      )}
      {!busy &&
        !lent &&
        // Paid before it is due, it can't be late.
        !early &&
        !!feeCategoryId &&
        (feeOpen ? (
          <>
            <AmountField
              label="Late fee"
              error={problem.at('fee')}
              value={lateFee}
              onChangeText={setLateFee}
              placeholder="0"
            />
            <Text style={styles.hintText}>Saved as its own expense. The EMI and the loan stay the same.</Text>
          </>
        ) : (
          <SheetLink label="Add a late fee" danger={false} onPress={() => setFeeOpen(true)} />
        ))}
    </ModalSheet>
  );
}
