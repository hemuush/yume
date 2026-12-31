import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import {
  updateAccount,
  listAccounts,
  archiveAccount,
  unarchiveAccount,
  deleteAccount,
  restoreAccount,
  getAccountTransactionCount,
  getAccountRuleCounts,
  accountHasRecords,
} from '@/db/ledger';
import { correctionText } from '@/lib/correction';
import { toMinor, toMajor, formatMoney, formatMoneyDisplay, formatMaskableMoney } from '@/lib/money';
import { isCard, openingLabel, openingToField, openingToMinor } from '@/lib/cardOpening';
import { usePrivacy } from '@/theme/PrivacyContext';
import type { Account, InvestmentKind } from '@/types';
import { ModalSheet, SheetLink } from '@/components/ModalSheet';
import { DraftCard } from '@/components/DraftCard';
import { modalFooterStyles as f } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { accountHue, accountIcon } from '@/lib/account';
import { FormInput } from '@/components/FormInput';
import { PrivateAmountField } from '@/components/PrivateAmountField';
import { useUnlockToReveal } from '@/hooks/useUnlockToReveal';
import { AccountReservations } from '@/features/goals/AccountReservations';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useUndoToast } from '@/components/UndoToast';
import { haptics } from '@/lib/haptics';
import { styles } from './profile.styles';
import { ACCOUNT_CHOICES, choiceOf, typeOfChoice, type AccountChoice } from './profile.constants';
import { InvestmentFields, fundingChoices } from './InvestmentFields';
import { errorMessage } from '@/lib/errorMessage';
import { CreditCardFields } from './CreditCardFields';
import { AccountTypeChips } from './AccountTypeChips';
import { readAccountForm, accountField, type AccountField } from './accountForm';
import { showAlert } from '@/components/AppDialog';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { removeBalanceCorrection, restoreBalanceCorrection } from '@/db/balanceCorrections';
import { SetBalanceSheet } from './SetBalanceSheet';

/** What the form opens on: the account as the fields hold it. */
function savedFields(account: Account) {
  return {
    name: account.name,
    choice: choiceOf(account.type, !!account.investment),
    kind: account.investment?.kind ?? null,
    fundingId: account.investment?.fundingAccountId ?? null,
    opening: openingToField(account.type, account.openingBalanceMinor),
    creditLimit: account.creditLimitMinor != null ? toMajor(account.creditLimitMinor).toString() : '',
    statementDay: account.statementDay != null ? String(account.statementDay) : '',
    dueDay: account.dueDay != null ? String(account.dueDay) : '',
    rate:
      account.investment && account.interestRateAnnualBp != null
        ? String(account.interestRateAnnualBp / 100)
        : '',
    maturity: account.investment?.maturityDate ?? '',
    since: account.investment?.investedSince ?? '',
    minDuePct: account.minDueBp != null ? String(account.minDueBp / 100) : '',
    minDueFloor: account.minDueFloorMinor != null ? String(toMajor(account.minDueFloorMinor)) : '',
  };
}

/**
 * Edit/archive/delete an account. Currency is not editable (see `updateAccount`). Any transaction history
 * means Archive only (keeps past numbers); an unused account can be deleted.
 */
export function AccountDetailModal({
  account,
  onClose,
  onChanged,
}: {
  account: Account | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { show: showUndo } = useUndoToast();
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const hideSavings = hideAmounts && account?.type === 'savings';
  const putInEarlier = (account?.openingBalanceMinor ?? 0) + (account?.correctedMinor ?? 0);
  const { reveal, guarded } = useUnlockToReveal();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [name, setName] = useState('');
  const [choice, setChoice] = useState<AccountChoice>('bank');
  const type = typeOfChoice(choice);
  const tracked = choice === 'investment';
  const [kind, setKind] = useState<InvestmentKind | null>(null);
  const [fundingId, setFundingId] = useState<string | null>(null);
  const [allAccounts, setAllAccounts] = useState<Account[]>([]);
  const [opening, setOpening] = useState('0');
  const [creditLimit, setCreditLimit] = useState('');
  const [statementDay, setStatementDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [rate, setRate] = useState('');
  const [maturity, setMaturity] = useState('');
  const [since, setSince] = useState('');
  const [minDuePct, setMinDuePct] = useState('');
  const [minDueFloor, setMinDueFloor] = useState('');
  const [txCount, setTxCount] = useState<number | null>(null);
  // No entries, but a corrected balance or value updates: it can't be deleted either.
  const [hasRecords, setHasRecords] = useState(false);
  // The usage check failed: we can't tell whether the account has history, so only the safe action
  // (archive) is offered, never delete.
  const [txCheckFailed, setTxCheckFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<AccountField | 'worth'>(error, setError);
  const [balanceOpen, setBalanceOpen] = useState(false);

  useEffect(() => {
    setBalanceOpen(false);
    if (!account) return;
    const fields = savedFields(account);
    setName(fields.name);
    setChoice(fields.choice);
    setKind(fields.kind);
    setFundingId(fields.fundingId);
    setOpening(fields.opening);
    setCreditLimit(fields.creditLimit);
    setStatementDay(fields.statementDay);
    setDueDay(fields.dueDay);
    setRate(fields.rate);
    setMaturity(fields.maturity);
    setSince(fields.since);
    setMinDuePct(fields.minDuePct);
    setMinDueFloor(fields.minDueFloor);
    setError(null);
    setTxCount(null);
    setTxCheckFailed(false);
    let cancelled = false;
    listAccounts()
      .then((list) => {
        if (!cancelled) setAllAccounts(list);
      })
      .catch(() => {});
    Promise.all([getAccountTransactionCount(account.id), accountHasRecords(account.id)])
      .then(([n, records]) => {
        if (cancelled) return;
        setHasRecords(records);
        setTxCount(n);
      })
      .catch(() => {
        if (!cancelled) setTxCheckFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [account]);

  const hasEntered = () => {
    if (!account) return false;
    const entered: ReturnType<typeof savedFields> = {
      name,
      choice,
      kind,
      fundingId,
      opening,
      creditLimit,
      statementDay,
      dueDay,
      rate,
      maturity,
      since,
      minDuePct,
      minDueFloor,
    };
    const opened = savedFields(account);
    return (Object.keys(opened) as (keyof typeof opened)[]).some((key) => entered[key] !== opened[key]);
  };
  const askThenClose = useConfirmClose(hasEntered, onClose);

  if (!account) return null;

  // What the field holds, as stored: untouched keeps the exact stored amount (it may carry paise), and a card's
  // text is what it owes, so a minus in it means the card started with money in it.
  const openingMinor =
    opening === openingToField(account.type, account.openingBalanceMinor) &&
    isCard(type) === isCard(account.type)
      ? account.openingBalanceMinor
      : openingToMinor(type, opening);

  const submit = () =>
    runAction(async () => {
      setError(null);
      const keptLimit =
        account.creditLimitMinor != null && creditLimit === toMajor(account.creditLimitMinor).toString();
      const read = readAccountForm({
        name,
        type,
        tracked,
        kind,
        openingBalanceMinor: openingMinor,
        creditLimitMinor: !creditLimit
          ? null
          : keptLimit
            ? account.creditLimitMinor
            : toMinor(Number(creditLimit)),
        statementDay,
        dueDay,
        minDuePct,
        minDueFloor,
        rate,
        maturity,
      });
      if (!read.values) {
        const field = accountField(read.error);
        if (field) problem.fail(field, read.error);
        else setError(read.error);
        return;
      }
      // Savings and investments are what "Hide amounts" hides: any other type shows this balance everywhere.
      if (account.type === 'savings' && type !== 'savings' && !(await reveal())) return;
      if (account.investment && !tracked) {
        const proceed = await new Promise<boolean>((resolve) =>
          showAlert(
            'Stop tracking its value?',
            'Its balance goes back to what your entries add up to. The value updates you saved are kept, in case you track it again.',
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Stop tracking', onPress: () => resolve(true) },
            ]
          )
        );
        if (!proceed) return;
      }
      setSaving(true);
      try {
        await updateAccount(account.id, {
          ...read.values,
          investedSince: tracked && openingMinor > 0 && since ? since : null,
          fundingAccountId: tracked ? fundingId : null,
        });
        onChanged();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  /** Saving a correction closes this form, so what was typed in it is saved or dropped first. */
  const openSetBalance = async () => {
    if (hasEntered()) {
      showAlert('Save your changes first', 'Then set the balance.');
      return;
    }
    if (hideSavings && !(await reveal())) return;
    setBalanceOpen(true);
  };

  const confirmArchive = async () => {
    // Archiving pauses the recurring entries on the account and unarchiving does not resume them, so the
    // person is told before, not left to find them paused.
    const counts = await getAccountRuleCounts(account.id).catch(() => null);
    const active = counts?.active ?? 0;
    showAlert(
      `Archive “${account.name}”?`,
      `Hides it from pickers and totals. Past entries keep it. You can unarchive it later.${
        active > 0
          ? ` Its ${active} scheduled ${active === 1 ? 'entry is' : 'entries are'} paused too, and stay${active === 1 ? 's' : ''} paused until you resume ${active === 1 ? 'it' : 'them'} in Scheduled.`
          : counts === null
            ? ' Any scheduled entries on this account will pause until you resume them in Scheduled.'
            : ''
      }`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () =>
            runAction(async () => {
              setBusy(true);
              try {
                await archiveAccount(account.id);
                onChanged();
              } catch (e) {
                showAlert('Couldn’t archive', errorMessage(e));
              } finally {
                setBusy(false);
              }
            }),
        },
      ]
    );
  };

  const onUnarchive = () =>
    runAction(async () => {
      setBusy(true);
      try {
        await unarchiveAccount(account.id);
        const { paused } = await getAccountRuleCounts(account.id).catch(() => ({ active: 0, paused: 0 }));
        onChanged();
        if (paused > 0) {
          showAlert(
            'Unarchived',
            `Its ${paused} scheduled ${paused === 1 ? 'entry is' : 'entries are'} still paused. Resume ${paused === 1 ? 'it' : 'them'} in Scheduled if you want ${paused === 1 ? 'it' : 'them'} to post again.`
          );
        }
      } catch (e) {
        showAlert('Couldn’t unarchive', errorMessage(e));
      } finally {
        setBusy(false);
      }
    });

  const deleteNow = () =>
    runAction(async () => {
      setBusy(true);
      try {
        const snapshot = await deleteAccount(account.id);
        haptics.warn();
        onChanged();
        showUndo(`Deleted “${account.name}”`, async () => {
          await restoreAccount(snapshot);
          onChanged();
        });
      } catch (e) {
        showAlert('Couldn’t delete', errorMessage(e));
      } finally {
        setBusy(false);
      }
    });

  const confirmDelete = () =>
    showAlert(`Delete “${account.name}”?`, 'You can undo this right after.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: deleteNow },
    ]);

  // The account's own card, which retints as you change its type, then the form.
  // Archive/delete is a quiet link at the end, not a second button beside Save.
  return (
    <ModalSheet
      dismissible={!saving && !busy}
      title="Edit account"
      visible
      onClose={askThenClose}
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : 'Save changes'}
            onPress={submit}
            disabled={saving || busy}
          />
        </View>
      }
    >
      <DraftCard
        hue={accountHue(type, accent)}
        icon={accountIcon(type, tracked ? { kind } : false)}
        title={name.trim() || account.name}
        kicker={ACCOUNT_CHOICES.find((t) => t.value === choice)?.label ?? ''}
        figure={
          hideSavings
            ? formatMaskableMoney(0, { currency: account.currency, masked: true })
            : formatMoneyDisplay(account.currentBalanceMinor, account.currency)
        }
        per={account.investment ? 'value' : 'balance'}
        meta={
          hideSavings
            ? undefined
            : account.investment
              ? `Invested ${formatMoney(account.investment.investedMinor, account.currency)}`
              : [
                  openingMinor < 0 && !Number.isNaN(openingMinor)
                    ? `Opened owing ${formatMoney(-openingMinor, account.currency)}`
                    : `Opened with ${formatMoney(openingMinor || 0, account.currency)}`,
                  correctionText(account),
                ]
                  .filter(Boolean)
                  .join(' · ')
        }
      />
      {/* An investment’s worth is set with Update value; hidden amounts are unlocked first, or not offered. */}
      {!account.archived && !account.investment && (!hideSavings || guarded) && (
        <SheetLink
          label="Set actual balance"
          danger={false}
          disabled={busy || saving}
          onPress={() => void openSetBalance()}
        />
      )}
      <AccountReservations account={account} onNavigate={askThenClose} />
      <AccountTypeChips
        value={choice}
        onChange={(next) => {
          setChoice(next);
          if (next !== 'investment') setFundingId(null);
        }}
      />
      <FormInput
        label="Name"
        error={problem.at('name')}
        value={name}
        onChangeText={setName}
        maxLength={80}
        placeholder="e.g. HDFC Savings"
      />
      {choice === 'investment' && (
        <InvestmentFields
          kind={kind}
          onKind={setKind}
          fundingId={fundingId}
          onFunding={setFundingId}
          rate={rate}
          onRate={setRate}
          rateError={problem.at('rate')}
          maturity={maturity}
          onMaturity={setMaturity}
          since={openingMinor > 0 ? since : null}
          onSince={setSince}
          choices={fundingChoices(allAccounts, account.currency, account.id)}
        />
      )}
      {hideSavings && !guarded ? (
        <Text style={styles.hintText}>Show amounts to change what it started with.</Text>
      ) : (
        <PrivateAmountField
          key={account.id}
          sensitive={account.type === 'savings'}
          label={openingLabel(type, tracked)}
          error={problem.at('opening')}
          value={opening}
          onChangeText={setOpening}
          placeholder="0"
        />
      )}
      {isCard(type) && opening.startsWith('-') && (
        <Text style={styles.hintText}>A minus means the card started with money in it, not a bill.</Text>
      )}
      {tracked && (
        <Text style={styles.hintText}>
          Only money put in earlier. Transfers you make in Yume are added on their own.
          {account.investment && !hideSavings
            ? ` Total invested: ${formatMoney(account.investment.investedMinor, account.currency)} (${formatMoney(putInEarlier, account.currency)} earlier + ${formatMoney(account.investment.investedMinor - putInEarlier, account.currency)} transferred in).`
            : ''}
        </Text>
      )}
      {type === 'credit_card' && (
        <CreditCardFields
          errorAt={problem.at}
          limit={creditLimit}
          onLimit={setCreditLimit}
          statementDay={statementDay}
          onStatementDay={setStatementDay}
          dueDay={dueDay}
          onDueDay={setDueDay}
          minDuePct={minDuePct}
          onMinDuePct={setMinDuePct}
          minDueFloor={minDueFloor}
          onMinDueFloor={setMinDueFloor}
        />
      )}
      {account.archived ? (
        <SheetLink
          label={busy ? 'Working…' : 'Unarchive account'}
          onPress={onUnarchive}
          disabled={busy || saving}
          danger={false}
        />
      ) : txCheckFailed ? (
        <>
          <Text style={styles.errorText}>
            Couldn’t check whether this account has entries. You can still archive it.
          </Text>
          <SheetLink
            label={busy ? 'Working…' : 'Archive account'}
            onPress={confirmArchive}
            disabled={busy || saving}
          />
        </>
      ) : txCount === null ? (
        <Text style={styles.hintText}>Checking usage…</Text>
      ) : txCount > 0 || hasRecords ? (
        <SheetLink
          label={
            busy
              ? 'Working…'
              : txCount > 0
                ? `Archive account · ${txCount} ${txCount === 1 ? 'entry' : 'entries'}`
                : 'Archive account'
          }
          onPress={confirmArchive}
          disabled={busy || saving}
        />
      ) : (
        <SheetLink
          label={busy ? 'Working…' : 'Delete account'}
          onPress={confirmDelete}
          disabled={busy || saving}
        />
      )}
      {balanceOpen && (
        <SetBalanceSheet
          account={account}
          onClose={() => setBalanceOpen(false)}
          onSaved={(correction) => {
            setBalanceOpen(false);
            haptics.confirm();
            onChanged();
            showUndo(`Set the balance of “${account.name}”`, async () => {
              await removeBalanceCorrection(correction.id);
              onChanged();
            });
          }}
          onRemoved={(removed) => {
            setBalanceOpen(false);
            haptics.warn();
            onChanged();
            showUndo('Correction removed', async () => {
              await restoreBalanceCorrection(removed);
              onChanged();
            });
          }}
        />
      )}
    </ModalSheet>
  );
}
