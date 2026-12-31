import { memo } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { Chip } from '@/components/Chip';
import { DateField } from '@/components/DateField';
import { useToday } from '@/hooks/useToday';
import { FormInput } from '@/components/FormInput';
import { NOTE_MAX_LENGTH } from '@/lib/textLimits';
import { inputMinor, formatMoneyExact } from '@/lib/money';
import type { Account } from '@/types';
import { styles } from './people.styles';
import { useSettleForm, type SettleForm as SettleFormStore } from './settleFormStore';

/**
 * A person's Settle page: how much, a note, the date, and whether cash moved. Its fields live in `form`, so typing draws
 * this page alone.
 */
export const SettleForm = memo(function SettleForm({
  form,
  accounts,
  balanceMinor,
  amountError,
}: {
  form: SettleFormStore;
  /** The accounts cash can move through. */
  accounts: Account[];
  /** The balance to the paisa, signed: positive when they owe you. */
  balanceMinor: number;
  amountError?: string | null;
}) {
  const { amount, note, dateIso, accountId } = useSettleForm(form);
  const today = useToday();
  return (
    <>
      <AmountField
        label="Amount"
        error={amountError}
        value={amount}
        onChangeText={form.setAmount}
        placeholder="0"
      />
      {balanceMinor !== 0 && (
        // One tap fills the whole balance, the usual way a friend's tab gets settled.
        <View style={styles.settleRow}>
          <Chip
            label={`Settle ${formatMoneyExact(Math.abs(balanceMinor))}`}
            active={inputMinor(amount) === Math.abs(balanceMinor)}
            onPress={() => form.setAmount(String(Math.abs(balanceMinor) / 100))}
          />
        </View>
      )}
      <FormInput
        label="Note (optional)"
        value={note}
        onChangeText={form.setNote}
        maxLength={NOTE_MAX_LENGTH}
        placeholder="e.g. Dinner split"
      />

      {/* A settle-up changes the balance at once, so it cannot be dated ahead. */}
      <DateField label="Date" value={dateIso} onChange={form.setDate} maxDate={today} pastFacing />

      <Text style={styles.fieldLabel}>Did money move?</Text>
      <View style={styles.chipRow}>
        <Chip label="Balance only" active={accountId === null} onPress={() => form.setAccount(null)} />
        {accounts.map((acc) => (
          <Chip
            key={acc.id}
            label={acc.name}
            active={accountId === acc.id}
            onPress={() => form.setAccount(acc.id)}
          />
        ))}
      </View>
      <Text style={styles.hintText}>
        {accountId
          ? balanceMinor < 0
            ? '“I owe more” adds money to the account; “I paid them back” takes it out.'
            : '“They owe more” takes money from the account; “They repaid” adds it.'
          : 'Changes only what’s owed. Choose an account if money moved.'}
      </Text>
    </>
  );
});
