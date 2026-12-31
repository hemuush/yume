import { useConfirmClose } from '@/hooks/useConfirmClose';
import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { createAccount, listAccounts } from '@/db/ledger';
import { getCachedCurrency, getDefaultCurrency, SUPPORTED_CURRENCIES } from '@/db/settings';
import { toMinor } from '@/lib/money';
import { openingLabel, openingToMinor } from '@/lib/cardOpening';
import type { Account, InvestmentKind } from '@/types';
import { ModalSheet } from '@/components/ModalSheet';
import { DraftCard } from '@/components/DraftCard';
import { useAccent } from '@/theme/AccentContext';
import { accountHue, accountIcon } from '@/lib/account';
import { modalFooterStyles as f } from '@/constants/theme';
import { FormInput } from '@/components/FormInput';
import { AmountField } from '@/components/AmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Chip } from '@/components/Chip';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { addValuation } from '@/db/valuations';
import { toLocalIsoDate } from '@/lib/date';
import { styles } from './profile.styles';
import { useStacked } from '@/hooks/useStacked';
import { ACCOUNT_CHOICES, typeOfChoice, type AccountChoice } from './profile.constants';
import { InvestmentFields, fundingChoices } from './InvestmentFields';
import { errorMessage } from '@/lib/errorMessage';
import { CreditCardFields } from './CreditCardFields';
import { AccountTypeChips } from './AccountTypeChips';
import { readAccountForm, accountField, type AccountField } from './accountForm';

export function AddAccountModal({
  visible,
  onClose,
  onCreated,
  initialChoice = 'bank',
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
  /** The type the form opens on (the Investments page opens it on Investment). */
  initialChoice?: AccountChoice;
}) {
  const stacked = useStacked();
  const { accent } = useAccent();
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [name, setName] = useState('');
  const [choice, setChoice] = useState<AccountChoice>(initialChoice);
  const type = typeOfChoice(choice);
  const tracked = choice === 'investment';
  const [kind, setKind] = useState<InvestmentKind | null>(null);
  const [fundingId, setFundingId] = useState<string | null>(null);
  const [existing, setExisting] = useState<Account[]>([]);
  const [opening, setOpening] = useState('0');
  const [creditLimit, setCreditLimit] = useState('');
  const [statementDay, setStatementDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [rate, setRate] = useState('');
  const [maturity, setMaturity] = useState('');
  const [since, setSince] = useState('');
  const [minDuePct, setMinDuePct] = useState('');
  const [minDueFloor, setMinDueFloor] = useState('');
  const [worth, setWorth] = useState('');
  const [currency, setCurrency] = useState(getCachedCurrency);
  const currencyChosen = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<AccountField | 'worth'>(error, setError);
  // Set once createAccount succeeds so a retry after a failed valuation only retries the valuation rather
  // than creating a duplicate account.
  const createdId = useRef<string | null>(null);

  // Defaults to the app currency each time the modal opens but stays changeable: a foreign account needs its
  // own currency at creation, since it can't be changed once transactions exist.
  useEffect(() => {
    if (!visible) return;
    let live = true;
    currencyChosen.current = false;
    setChoice(initialChoice);
    getDefaultCurrency()
      .then((value) => {
        if (live && !currencyChosen.current) setCurrency(value);
      })
      .catch(() => {});
    // The accounts an investment's money could come from.
    listAccounts()
      .then((list) => {
        if (live) setExisting(list);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visible, initialChoice]);

  const reset = () => {
    setName('');
    setChoice(initialChoice);
    setKind(null);
    setFundingId(null);
    setOpening('0');
    setCreditLimit('');
    setStatementDay('');
    setDueDay('');
    setRate('');
    setMaturity('');
    setSince('');
    setMinDuePct('');
    setMinDueFloor('');
    setWorth('');
    setError(null);
    createdId.current = null;
    setCurrency(getCachedCurrency());
  };

  // Every close starts clean: reopening puts the type back to its default, so anything left typed (a card debt)
  // would be saved as that type instead. If the account was created but its valuation failed, the account
  // exists, so the list is refreshed too.
  const close = () => {
    const partial = createdId.current !== null;
    reset();
    if (partial) onCreated();
    onClose();
  };

  // An account already created has nothing left to lose: closing only leaves out its first value.
  const askThenClose = useConfirmClose(
    () =>
      createdId.current === null &&
      // It opens on 0: emptying that, or typing it again, enters nothing.
      (Number(opening) !== 0 ||
        [name, worth, creditLimit, statementDay, dueDay, minDuePct, minDueFloor, rate, maturity, since].some(
          (text) => text.trim()
        )),
    close
  );

  const submit = () =>
    runAction(async () => {
      setError(null);
      const read = readAccountForm({
        name,
        type,
        tracked,
        kind,
        openingBalanceMinor: openingToMinor(type, opening),
        creditLimitMinor: creditLimit ? toMinor(Number(creditLimit)) : null,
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
      const { openingBalanceMinor } = read.values;
      const worthMinor = tracked && worth.trim() ? toMinor(Number(worth)) : null;
      if (worthMinor !== null && (!Number.isFinite(worthMinor) || worthMinor < 0)) {
        problem.fail('worth', 'Enter what it is worth today');
        return;
      }
      // Money added at what it is worth today is counted from today. Money that has already grown or shrunk went
      // in earlier, so with no date given it stays undated and the Investments page asks for one.
      const countsFromToday = worthMinor === null || worthMinor === openingBalanceMinor;
      const investedSince = since || (countsFromToday ? toLocalIsoDate(new Date()) : null);
      setSaving(true);
      try {
        if (createdId.current === null) {
          const created = await createAccount({
            ...read.values,
            currency,
            investedSince: tracked && openingBalanceMinor > 0 ? investedSince : null,
            fundingAccountId: tracked ? fundingId : null,
          });
          createdId.current = created.id;
        }
        if (worthMinor !== null) {
          await addValuation(createdId.current, { date: toLocalIsoDate(new Date()), valueMinor: worthMinor });
        }
        reset();
        onCreated();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  const fundingOptions = fundingChoices(existing, currency);

  // The new account's card, tinted by the type you pick, then the form.
  return (
    <ModalSheet
      dismissible={!saving}
      title="New account"
      visible={visible}
      onClose={askThenClose}
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : 'Create account'}
            onPress={submit}
            disabled={saving}
          />
        </View>
      }
    >
      <DraftCard
        hue={accountHue(type, accent)}
        icon={accountIcon(type, tracked ? { kind } : false)}
        title={name.trim() || 'New account'}
        kicker={ACCOUNT_CHOICES.find((t) => t.value === choice)?.label ?? ''}
      />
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
      {choice === 'savings' && <Text style={styles.hintText}>Move money in and out with transfers.</Text>}
      {choice === 'investment' && (
        <Text style={styles.hintText}>
          Money moves in with a transfer or a SIP. You update what it is worth.
        </Text>
      )}
      <Text style={styles.fieldLabel}>Currency</Text>
      <View style={stacked ? styles.chipRow : styles.chipGrid}>
        {SUPPORTED_CURRENCIES.map((c) => (
          <View key={c.code} style={!stacked && styles.chipFifth}>
            <Chip
              fill={!stacked}
              label={c.code}
              active={currency === c.code}
              onPress={() => {
                currencyChosen.current = true;
                setCurrency(c.code);
                // The account picked to pay from is in the old currency, and no longer listed to be unpicked.
                if (c.code !== currency) setFundingId(null);
              }}
            />
          </View>
        ))}
      </View>
      <Text style={styles.hintText}>Fixed once the account has entries.</Text>
      <View style={styles.pairRow}>
        <View style={styles.pairCell}>
          <AmountField
            label={openingLabel(type, tracked)}
            error={problem.at('opening')}
            value={opening}
            onChangeText={setOpening}
            placeholder="0"
          />
        </View>
        {tracked && (
          <View style={styles.pairCell}>
            <AmountField
              label="Worth now (optional)"
              error={problem.at('worth')}
              value={worth}
              onChangeText={setWorth}
              placeholder="Add it later"
            />
          </View>
        )}
      </View>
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
          since={openingToMinor(type, opening) > 0 ? since : null}
          onSince={setSince}
          choices={fundingOptions}
        />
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
    </ModalSheet>
  );
}
