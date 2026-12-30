import { View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { FieldError } from '@/components/FieldError';
import { Chip } from '@/components/Chip';
import { DateField } from '@/components/DateField';
import { FormInput } from '@/components/FormInput';
import { SheetTabs } from '@/components/SheetTabs';
import { Text } from '@/components/Text';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import type { Account, LoanDirection, LoanRateType } from '@/types';
import { CountStepper, OptionCards, type Option } from './AddLoanParts';
import { styles } from './loans.styles';
import type { LoanSetup } from './useLoanSetup';

const RATE_TYPES: { label: string; value: LoanRateType }[] = [
  { label: 'Fixed', value: 'fixed' },
  { label: 'Floating', value: 'floating' },
];

const DIRECTIONS: Option<LoanDirection>[] = [
  { value: 'borrowed', title: 'I borrowed', sub: 'From a bank or a person', icon: 'bank-outline' },
  { value: 'lent', title: 'I lent', sub: 'Money someone owes me', icon: 'hand-coin-outline' },
];

const TIMINGS: Option<'new' | 'existing'>[] = [
  { value: 'new', title: 'New loan', sub: 'Money moves now; Yume records it', icon: 'swap-horizontal' },
  { value: 'existing', title: 'Already running', sub: 'Started earlier; nothing recorded', icon: 'history' },
];

/** Tenure shortcuts, in years; the loan itself is stored in months. */
const TENURE_YEARS = [1, 3, 5, 10, 20];

/** Step 1: who it is with, the amount, the rate and the tenure. */
export function LoanBasicsStep({ setup }: { setup: LoanSetup }) {
  const {
    direction,
    counterparty,
    people,
    personId,
    principal,
    rate,
    rateType,
    tenure,
    tenureCustom,
    trackAsset,
    assetLabel,
    assetValue,
  } = setup;
  return (
    <>
      <OptionCards options={DIRECTIONS} value={direction} onChange={setup.pickDirection} />
      <FormInput
        label={direction === 'borrowed' ? 'Lender' : 'Borrower'}
        value={counterparty}
        onChangeText={setup.typeCounterparty}
        maxLength={80}
        placeholder={direction === 'borrowed' ? 'e.g. HDFC Bank' : 'e.g. Roommate'}
        autoCapitalize="words"
      />
      {people.length > 0 && (
        <View style={styles.chipRow}>
          {people.map((p) => (
            <Chip key={p.id} label={p.name} active={personId === p.id} onPress={() => setup.pickPerson(p)} />
          ))}
        </View>
      )}
      <AmountField
        label="Amount"
        value={principal}
        onChangeText={setup.setPrincipal}
        placeholder="e.g. 500000"
      />
      <View style={styles.pairRow}>
        <View style={styles.pairCell}>
          <AmountField
            label="Interest rate (% a year)"
            error={setup.errorAt('rate')}
            value={rate}
            onChangeText={setup.setRate}
            placeholder="e.g. 9.5"
          />
        </View>
        <View style={styles.pairCell}>
          <Text style={styles.fieldLabel}>Rate type</Text>
          <SheetTabs options={RATE_TYPES} value={rateType} onChange={setup.setRateType} />
        </View>
      </View>
      {rateType === 'floating' && (
        <Text style={styles.hintText}>When the rate changes, update it from the loan’s menu.</Text>
      )}
      <Text style={styles.fieldLabel}>Tenure</Text>
      <View style={styles.chipRow}>
        {TENURE_YEARS.map((y) => (
          <Chip
            key={y}
            label={`${y} ${y === 1 ? 'yr' : 'yrs'}`}
            active={!tenureCustom && tenure === String(y * 12)}
            onPress={() => setup.pickTenure(y)}
          />
        ))}
        <Chip label="Custom" active={tenureCustom} onPress={setup.customTenure} />
      </View>
      {tenureCustom ? (
        <AmountField
          decimal={false}
          label="Tenure (months)"
          error={setup.errorAt('tenure')}
          value={tenure}
          onChangeText={setup.setTenure}
          placeholder="e.g. 60"
        />
      ) : null}

      {direction === 'borrowed' && (
        <>
          <View style={styles.assetRow}>
            <View style={styles.assetCopy}>
              <Text style={styles.assetTitle}>Track what it paid for</Text>
              <Text style={styles.assetHint}>
                {trackAsset
                  ? 'Its value counts toward your net worth.'
                  : 'A home or car, to count its value too.'}
              </Text>
            </View>
            <ToggleSwitch
              accessibilityLabel="Track what it paid for"
              value={trackAsset}
              onChange={setup.setTrackAsset}
            />
          </View>
          {trackAsset && (
            <View style={styles.pairRow}>
              <View style={styles.pairCell}>
                <FormInput
                  label="What is it?"
                  value={assetLabel}
                  onChangeText={setup.setAssetLabel}
                  maxLength={80}
                  placeholder="e.g. Home, Car"
                />
              </View>
              <View style={styles.pairCell}>
                <AmountField
                  label="Worth now (optional)"
                  error={setup.errorAt('asset')}
                  value={assetValue}
                  onChangeText={setup.setAssetValue}
                  placeholder="e.g. 3500000"
                />
              </View>
            </View>
          )}
        </>
      )}
    </>
  );
}

/** Step 2: a new loan's dates and account, or how far a running one has got. */
export function LoanStartStep({ setup }: { setup: LoanSetup }) {
  const {
    direction,
    loanTiming,
    startDate,
    emiStartDate,
    accounts,
    disbAccountId,
    repayAccountId,
    disbFee,
    tenureMonths,
  } = setup;
  return (
    <>
      <Text style={styles.fieldLabel}>When did it start?</Text>
      <OptionCards options={TIMINGS} value={loanTiming} onChange={setup.setLoanTiming} />

      {loanTiming === 'new' ? (
        <>
          <View style={styles.pairRow}>
            <View style={styles.pairCell}>
              <DateField label="Disbursement date" value={startDate} onChange={setup.pickStartDate} />
            </View>
            <View style={styles.pairCell}>
              <DateField
                label="First EMI due date"
                value={emiStartDate}
                onChange={setup.pickEmiDate}
                minDate={startDate}
              />
            </View>
          </View>
          <FieldError message={setup.errorAt('emiDate')} />
          <Text style={styles.fieldLabel}>
            {direction === 'borrowed' ? 'Deposit into' : 'Pay from'} account
          </Text>
          <AccountChips accounts={accounts} selectedId={disbAccountId} onPick={setup.setDisbAccountId} />
          <FieldError message={setup.errorAt('account')} />
          {direction === 'borrowed' && (
            <>
              <AmountField
                label="Processing fee deducted (optional)"
                error={setup.errorAt('fee')}
                value={disbFee}
                onChangeText={setup.setDisbFee}
                placeholder="0"
              />
              <Text style={styles.hintText}>Saved as its own expense on the same day.</Text>
            </>
          )}
        </>
      ) : (
        <>
          <View style={styles.pairRow}>
            <View style={styles.pairCell}>
              <DateField
                label="First EMI period started on"
                value={startDate}
                onChange={setup.pickStartDate}
              />
            </View>
            <View style={styles.pairCell}>
              <Text style={styles.fieldLabel}>EMIs already paid</Text>
              <CountStepper
                label="EMIs paid"
                value={setup.paidCount}
                max={tenureMonths > 0 ? tenureMonths : 600}
                onChange={setup.pickPaidCount}
              />
            </View>
          </View>
          <FieldError message={setup.errorAt('paid')} />
          <Text style={styles.fieldLabel}>
            {direction === 'lent' ? 'Future repayments arrive in' : 'Future EMIs come out of'}
          </Text>
          <AccountChips accounts={accounts} selectedId={repayAccountId} onPick={setup.setRepayAccountId} />
          <FieldError message={setup.errorAt('account')} />
          <Text style={styles.hintText}>Nothing is recorded for money that moved before Yume.</Text>
        </>
      )}
    </>
  );
}

function AccountChips({
  accounts,
  selectedId,
  onPick,
}: {
  accounts: Account[];
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  if (accounts.length === 0)
    return (
      <Text style={styles.hintText}>Add a bank or cash account first: the money moves through one.</Text>
    );
  return (
    <View style={styles.chipRow}>
      {accounts.map((acc) => (
        <Chip key={acc.id} label={acc.name} active={selectedId === acc.id} onPress={() => onPick(acc.id)} />
      ))}
    </View>
  );
}
