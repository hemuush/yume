import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Transaction, Account } from '@/types';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { PrivateAmountField } from '@/components/PrivateAmountField';
import { DateField } from '@/components/DateField';
import { Chip } from '@/components/Chip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { toMinor, formatMaskableMoney } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonthYear } from '@/lib/dateLabels';
import { errorMessage } from '@/lib/errorMessage';
import { emitTransactionsChanged } from '@/lib/dataEvents';
import { usePrivacy } from '@/theme/PrivacyContext';
import { showAlert } from '@/components/AppDialog';
import {
  getExpectedRefund,
  expectRefund,
  receiveRefund,
  closeExpectedRefund,
  refundCandidates,
  undoRefundReceipt,
  ExpectedRefund,
} from '@/db/refundTracking';
import { styles } from './transactions.styles';
import { FigureFacts } from '@/features/shared/FigureFacts';
import { SheetSection } from '@/features/shared/SheetSection';
import { InsightDisclosure } from '@/components/InsightCard';
import { useFieldError } from '@/hooks/useFieldError';
import { FieldError } from '@/components/FieldError';
import { FormError } from '@/components/FormError';
import { asSentence } from '@/lib/sentence';

export function RefundTracker({
  transaction,
  accounts,
  onChanged,
  request,
  sensitive = false,
}: {
  transaction: Transaction;
  accounts: Account[];
  /** May be async: the tracker waits for it before it says the change is saved. */
  onChanged: () => void | Promise<void>;
  sensitive?: boolean;
  request?: { sequence: number; mode: 'expect' | 'receive' };
}) {
  const [refund, setRefund] = useState<ExpectedRefund | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState<string | null>(null);
  const [expected, setExpected] = useState('');
  const [date, setDate] = useState(() => toLocalIsoDate(new Date()));
  const [hasDue, setHasDue] = useState(false);
  const [due, setDue] = useState(() => toLocalIsoDate(new Date()));
  const [pickedAccountId, setAccountId] = useState(transaction.accountId);
  const [candidates, setCandidates] = useState<{ id: string; date: string; amount_minor: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'account' | 'received'>(error, setError);
  const { hideAmounts } = usePrivacy();
  const currency = accounts.find((a) => a.id === transaction.accountId)?.currency ?? 'INR';
  const receivingAccounts = accounts.filter(
    (a) => !a.archived && a.type !== 'savings' && a.currency === currency
  );
  // Starts on the account that paid, unless it can no longer take money: then none is chosen for the person.
  const accountId = receivingAccounts.find((a) => a.id === pickedAccountId)?.id;
  const money = (minor: number) =>
    formatMaskableMoney(minor, {
      currency,
      masked: hideAmounts && (sensitive || !!refund?.isSensitive),
      exact: true,
    });
  // "Received now" on a purchase with nothing (more) expected: up to what of its price has not come back.
  // Once something is saved that ask is answered: the form isn't left open to be saved a second time.
  const [answered, setAnswered] = useState<number | null>(null);
  const receiving = request?.mode === 'receive' && request.sequence !== answered;
  const unexpected = receiving && (!refund || refund.closed || refund.remainingMinor === 0);
  const leftMinor = unexpected
    ? Math.max(0, transaction.amountMinor - (refund?.receivedMinor ?? 0))
    : (refund?.remainingMinor ?? 0);
  // All of what can still come back, until another amount is typed; blank while amounts are hidden.
  const received =
    amount ?? (hideAmounts && (sensitive || refund?.isSensitive) ? '' : String(leftMinor / 100));
  useEffect(() => {
    let live = true;
    Promise.all([getExpectedRefund(transaction.id), refundCandidates(transaction.id)])
      .then(([r, cs]) => {
        if (!live) return;
        setRefund(r);
        setCandidates(cs);
        setExpected(String((r?.expectedMinor ?? transaction.amountMinor) / 100));
        setHasDue(!!r?.dueDate);
        if (r?.dueDate) setDue(r.dueDate);
        setLoaded(true);
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [transaction.id, transaction.amountMinor]);
  useEffect(() => {
    // Asking to record money leaves an edit that was open: only one of the two forms shows at a time.
    if (request) setEditing(request.mode === 'expect');
  }, [request]);
  const run = useSaveOnce(async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
      return;
    }
    // Money/expectation changes are committed. Never present a later refresh error as a failed write.
    emitTransactionsChanged();
    // Blank until the new remaining amount is read: the old one here would invite recording it twice.
    setAmount('');
    if (request) setAnswered(request.sequence);
    setEditing(false);
    try {
      const [updated, matches] = await Promise.all([
        getExpectedRefund(transaction.id),
        refundCandidates(transaction.id),
      ]);
      setRefund(updated);
      setCandidates(matches);
      await onChanged();
      setAmount(null);
    } catch (e) {
      setError(
        `Saved. Couldn’t refresh the refund details: ${asSentence(errorMessage(e))} Reopen this entry; don’t record it again.`
      );
    } finally {
      setBusy(false);
    }
  });
  // Most purchases have no refund to track: nothing is drawn for them, nor while that is being looked up.
  if (!refund && !editing && !unexpected && !error) return null;
  return (
    <SheetSection title="Money coming back" note={refund?.closed ? 'No longer tracked' : undefined}>
      <FormError message={problem.rest} />
      {!loaded ? (
        error && <Text style={styles.hintText}>Close this entry and open it again to retry.</Text>
      ) : (
        <>
          {refund && (
            <>
              <FigureFacts
                facts={[
                  { label: 'Still expected', value: money(refund.remainingMinor) },
                  { label: 'Received', value: money(refund.receivedMinor) },
                ]}
              />
              {refund.dueDate && (
                <Text style={styles.hintText}>Expected by {dayMonthYear(refund.dueDate)}</Text>
              )}
              {refund.dueDate && refund.dueDate < toLocalIsoDate(new Date()) && refund.remainingMinor > 0 && (
                <Text style={styles.errorText}>Past the expected date</Text>
              )}
              {refund.receipts.length > 0 && (
                <InsightDisclosure title={`Received · ${refund.receipts.length}`}>
                  {refund.receipts.map((r) => (
                    <View key={r.id} style={styles.splitPart}>
                      <Text style={styles.splitPartName}>
                        {dayMonthYear(r.date)} · {money(r.amountMinor)}
                      </Text>
                      <PrimaryButton
                        compact
                        variant="secondary"
                        title={r.createdTransaction ? 'Undo receipt' : 'Unlink receipt'}
                        disabled={busy}
                        onPress={() =>
                          showAlert(
                            'Undo this refund receipt?',
                            r.createdTransaction
                              ? 'The refund entry is deleted and its amount is expected again.'
                              : 'The refund entry stays. Only its link to this purchase is removed.',
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Undo',
                                style: 'destructive',
                                onPress: () => void run(() => undoRefundReceipt(r.id)),
                              },
                            ]
                          )
                        }
                      />
                    </View>
                  ))}
                </InsightDisclosure>
              )}
            </>
          )}
          {editing || (!refund && !unexpected) ? (
            <>
              <PrivateAmountField
                sensitive={sensitive || !!refund?.isSensitive}
                label="Expected refund amount"
                value={expected}
                onChangeText={setExpected}
              />
              <View style={styles.splitPart}>
                <Text style={styles.splitPartName}>Expected by a date</Text>
                <ToggleSwitch accessibilityLabel="Expected refund date" value={hasDue} onChange={setHasDue} />
              </View>
              {hasDue && (
                <DateField label="Expected date" value={due} onChange={setDue} minDate={transaction.date} />
              )}
              <Text style={styles.hintText}>Your balance changes only when the money arrives.</Text>
              <PrimaryButton
                title="Save"
                loading={busy}
                disabled={busy}
                onPress={() =>
                  void run(() => expectRefund(transaction.id, toMinor(Number(expected)), hasDue ? due : null))
                }
              />
              <PrimaryButton
                compact
                variant="secondary"
                title="Cancel"
                disabled={busy}
                onPress={() => {
                  setEditing(false);
                  setExpected(String((refund?.expectedMinor ?? transaction.amountMinor) / 100));
                  setHasDue(!!refund?.dueDate);
                  if (refund?.dueDate) setDue(refund.dueDate);
                  setError(null);
                }}
              />
            </>
          ) : (
            <>
              {leftMinor > 0 && (unexpected || !refund?.closed) && (
                <InsightDisclosure
                  key={request?.mode === 'receive' ? request.sequence : 0}
                  initiallyOpen={request?.mode === 'receive'}
                  title="Record money received"
                >
                  <AmountField
                    label="Refund received"
                    error={problem.at('received')}
                    value={received}
                    onChangeText={setAmount}
                  />
                  <DateField
                    label="Received date"
                    value={date}
                    onChange={setDate}
                    minDate={transaction.date}
                    maxDate={toLocalIsoDate(new Date())}
                  />
                  <View style={styles.chipRow}>
                    {receivingAccounts.map((a) => (
                      <Chip
                        key={a.id}
                        label={a.name}
                        active={a.id === accountId}
                        onPress={() => setAccountId(a.id)}
                      />
                    ))}
                  </View>
                  <FieldError message={problem.at('account')} />
                  <PrimaryButton
                    title="Record refund"
                    loading={busy}
                    disabled={busy}
                    onPress={() =>
                      void run(async () => {
                        if (!accountId)
                          throw problem.fail('account', 'Choose the account the refund came into.');
                        const amountMinor = toMinor(Number(received));
                        if (!(amountMinor > 0))
                          throw problem.fail('received', 'Enter the amount that came back.');
                        await receiveRefund(transaction.id, {
                          amountMinor,
                          date,
                          accountId,
                          ...(unexpected ? { receivedNow: true } : {}),
                        });
                      })
                    }
                  />
                  {candidates.length > 0 && (
                    <>
                      <Text style={styles.hintText}>Already logged? Link it instead.</Text>
                      <View style={styles.chipRow}>
                        {candidates.map((c) => (
                          <Chip
                            key={c.id}
                            active={false}
                            label={`${dayMonthYear(c.date)} · ${money(c.amount_minor)}`}
                            onPress={() =>
                              void run(() =>
                                receiveRefund(transaction.id, {
                                  amountMinor: c.amount_minor,
                                  date: c.date,
                                  // The linked entry already has its own account.
                                  accountId: transaction.accountId,
                                  existingRefundId: c.id,
                                  ...(unexpected ? { receivedNow: true } : {}),
                                })
                              )
                            }
                          />
                        ))}
                      </View>
                    </>
                  )}
                </InsightDisclosure>
              )}
              {receiving && leftMinor === 0 && (
                <Text style={styles.hintText}>All of what this cost has come back.</Text>
              )}
              {refund && (
                <InsightDisclosure title="Manage tracking">
                  <PrimaryButton
                    compact
                    variant="secondary"
                    title={refund.closed ? 'Track again' : 'Edit expected refund'}
                    disabled={busy}
                    onPress={() => setEditing(true)}
                  />
                  {refund.remainingMinor > 0 && (
                    <PrimaryButton
                      compact
                      variant="secondary"
                      title="Stop tracking"
                      disabled={busy}
                      onPress={() =>
                        showAlert(
                          'Stop tracking this refund?',
                          'Refunds already received stay in your entries.',
                          [
                            { text: 'Keep tracking', style: 'cancel' },
                            {
                              text: 'Stop tracking',
                              onPress: () => void run(() => closeExpectedRefund(transaction.id)),
                            },
                          ]
                        )
                      }
                    />
                  )}
                </InsightDisclosure>
              )}
            </>
          )}
        </>
      )}
    </SheetSection>
  );
}
