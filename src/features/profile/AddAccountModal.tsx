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
import { FormError } from '@/components/FormError';
import { addValuation } from '@/db/valuations';
import { toLocalIsoDate } from '@/lib/date';
import { styles } from './profile.styles';
import { useStacked } from '@/hooks/useStacked';
import { ACCOUNT_CHOICES, typeOfChoice, type AccountChoice } from './profile.constants';
import { InvestmentFields, fundingChoices } from './InvestmentFields';
import { errorMessage } from '@/lib/errorMessage';
import { earnsKnownRate, parseYearlyRate } from '@/lib/investment';
import { CardCycleFields, MinDueFields } from './CardCycleFields';
import { parseCycleDays, parseMinDue } from '@/lib/cardCycle';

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

  const submit = () =>
    runAction(async () => {
      setError(null);
      if (!name.trim()) {
        setError('Enter a name');
        return;
      }
      const openingBalanceMinor = openingToMinor(type, opening);
      const creditLimitMinor =
        type === 'credit_card' && creditLimit ? toMinor(parseFloat(creditLimit)) : null;
      if (
        !Number.isFinite(openingBalanceMinor) ||
        (creditLimitMinor !== null && !Number.isFinite(creditLimitMinor))
      ) {
        setError('Enter a valid opening balance and credit limit');
        return;
      }
      const days =
        type === 'credit_card' ? parseCycleDays(statementDay, dueDay) : { statementDay: null, dueDay: null };
      if ('error' in days) {
        setError(days.error);
        return;
      }
      const minDue =
        type === 'credit_card'
          ? parseMinDue(minDuePct, minDueFloor)
          : { minDueBp: null, minDueFloorMinor: null };
      if ('error' in minDue) {
        setError(minDue.error);
        return;
      }
      const tracking = tracked;
      const knownRate = tracking && earnsKnownRate(kind);
      const parsedRate = knownRate ? parseYearlyRate(rate) : { rateBp: null };
      if ('error' in parsedRate) {
        setError(parsedRate.error);
        return;
      }
      const worthMinor = tracking && worth.trim() ? toMinor(parseFloat(worth)) : null;
      if (worthMinor !== null && (!Number.isFinite(worthMinor) || worthMinor < 0)) {
        setError('Enter what it is worth today');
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
            name: name.trim(),
            type,
            currency,
            openingBalanceMinor,
            creditLimitMinor,
            statementDay: days.statementDay,
            dueDay: days.dueDay,
            minDueBp: minDue.minDueBp,
            minDueFloorMinor: minDue.minDueFloorMinor,
            rateBp: parsedRate.rateBp,
            maturityDate: knownRate && kind === 'fixed_deposit' && maturity ? maturity : null,
            investedSince: tracking && openingBalanceMinor > 0 ? investedSince : null,
            tracked: tracking,
            investmentKind: tracking ? kind : null,
            fundingAccountId: tracking ? fundingId : null,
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

  const trackingNow = tracked;
  const fundingOptions = fundingChoices(existing, currency);

  // The calm-sheets sign-off (Direction C): the new account's card, tinted
  // by the type you pick, with its opening balance.
  return (
    <ModalSheet
      dismissible={!saving}
      title="Account setup"
      visible={visible}
      onClose={close}
      footer={
        <View style={f.footerCol}>
          <FormError message={error} style={styles.errorText} />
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
      <Text style={styles.fieldLabel}>Type</Text>
      <View style={stacked ? styles.chipRow : styles.chipGrid}>
        {ACCOUNT_CHOICES.map((t) => (
          <View key={t.value} style={!stacked && styles.chipThird}>
            <Chip
              fill={!stacked}
              label={t.label}
              active={choice === t.value}
              onPress={() => {
                setChoice(t.value);
                if (t.value !== 'investment') setFundingId(null);
              }}
            />
          </View>
        ))}
      </View>
      <FormInput
        label="Name"
        value={name}
        onChangeText={setName}
        maxLength={80}
        placeholder="e.g. HDFC Savings"
      />
      {choice === 'savings' && (
        <Text style={styles.hintText}>
          Move money in with a transfer; a withdrawal is a transfer back out.
        </Text>
      )}
      {choice === 'investment' && (
        <Text style={styles.hintText}>
          For an index fund, stocks, gold or a deposit: money moves in with a transfer or a SIP, and you tell
          Yume what it is worth.
        </Text>
      )}
      <Text style={styles.fieldLabel}>Currency</Text>
      <View style={stacked ? styles.chipRow : styles.chipGrid}>
        {SUPPORTED_CURRENCIES.map((c) => (
          <View key={c.code} style={!stacked && styles.chipEven}>
            <Chip
              fill={!stacked}
              label={c.code}
              active={currency === c.code}
              onPress={() => {
                currencyChosen.current = true;
                setCurrency(c.code);
              }}
            />
          </View>
        ))}
      </View>
      <Text style={styles.hintText}>Fixed once the account has entries.</Text>
      <View style={styles.pairRow}>
        <View style={styles.pairCell}>
          <AmountField
            label={openingLabel(type, trackingNow)}
            value={opening}
            onChangeText={setOpening}
            placeholder="0"
          />
        </View>
        {trackingNow && (
          <View style={styles.pairCell}>
            <AmountField
              label="Worth today (optional)"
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
          maturity={maturity}
          onMaturity={setMaturity}
          since={openingToMinor(type, opening) > 0 ? since : null}
          onSince={setSince}
          choices={fundingOptions}
        />
      )}
      {type === 'credit_card' && (
        <>
          <AmountField
            label="Credit limit"
            value={creditLimit}
            onChangeText={setCreditLimit}
            placeholder="e.g. 100000"
          />
          <CardCycleFields
            statementDay={statementDay}
            dueDay={dueDay}
            onChangeStatementDay={setStatementDay}
            onChangeDueDay={setDueDay}
          />
          <MinDueFields
            pct={minDuePct}
            floor={minDueFloor}
            onChangePct={setMinDuePct}
            onChangeFloor={setMinDueFloor}
          />
        </>
      )}
    </ModalSheet>
  );
}
