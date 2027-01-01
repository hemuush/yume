import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { AmountField } from '@/components/AmountField';
import { Chip } from '@/components/Chip';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SheetTabs } from '@/components/SheetTabs';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import { formatMaskableMoney, formatMoneyExact, toMinor } from '@/lib/money';
import { expectedLeft, type WithdrawalAsk } from '@/lib/withdrawal';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import type { WithdrawalAnswer } from './useWithdrawalAsk';

const CHOICES: { label: string; value: 'part' | 'all' }[] = [
  { label: 'Sold part', value: 'part' },
  { label: 'Sold all', value: 'all' },
];

/**
 * Asked before a withdrawal from an investment is saved: whether it was all of it, or what the rest is worth (and how
 * many units are left, when they are kept). The value is saved with the transfer, never without being said here.
 */
export function WithdrawalSheet({
  ask,
  onAnswer,
}: {
  ask: WithdrawalAsk | null;
  onAnswer: (answer: WithdrawalAnswer) => void;
}) {
  const { hideAmounts } = usePrivacy();
  // The last question stays drawn while the sheet closes.
  const [shown, setShown] = useState(ask);
  if (ask && ask !== shown) setShown(ask);
  const [choice, setChoice] = useState<'part' | 'all'>('part');
  const [value, setValue] = useState('');
  const [units, setUnits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'left' | 'units'>(error, setError);
  const start = useEffectEvent(() => {
    setChoice(ask && expectedLeft(ask) === 0 ? 'all' : 'part');
    setValue('');
    setUnits('');
    setError(null);
  });
  useEffect(() => {
    if (ask) start();
  }, [ask]);
  if (!shown) return null;

  const { account } = shown;
  const heldUnits = account.investment?.units ?? null;
  const left = expectedLeft(shown);
  const submit = () => {
    if (choice === 'all') {
      onAnswer({ left: { valueMinor: 0, ...(heldUnits != null ? { units: 0 } : {}) } });
      return;
    }
    const valueMinor = value.trim() ? toMinor(Number(value)) : NaN;
    if (!Number.isFinite(valueMinor) || valueMinor < 0) {
      problem.fail('left', 'Enter what is left of it, or choose Sold all');
      return;
    }
    const unitsLeft = units.trim() ? Number(units) : null;
    if (unitsLeft != null && (!Number.isFinite(unitsLeft) || unitsLeft < 0)) {
      problem.fail('units', 'Enter the units left, or leave it blank');
      return;
    }
    // Left blank, the old count is forgotten (as the hint says) rather than kept as if nothing was sold.
    onAnswer({ left: { valueMinor, ...(heldUnits != null ? { units: unitsLeft } : {}) } });
  };

  return (
    <ModalSheet
      visible={!!ask}
      onClose={() => onAnswer(null)}
      title={`Taking out ${formatMoneyExact(shown.amountMinor, account.currency)}`}
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton title="Save" onPress={submit} />
          {/* More than it was worth can’t be left alone: it would show the investment below zero. */}
          {left != null && (
            <PrimaryButton
              title="Update it later"
              variant="secondary"
              onPress={() => onAnswer({ left: null })}
            />
          )}
        </View>
      }
    >
      <Text style={styles.lead}>
        {left == null
          ? `${account.name} was last worth ${formatMaskableMoney(shown.valueMinor, { currency: account.currency, masked: hideAmounts })}, less than this. Say what is left so its value stays right.`
          : `Is there anything left in ${account.name}?`}
      </Text>
      <SheetTabs
        options={CHOICES}
        value={choice}
        onChange={(next) => {
          setChoice(next);
          setError(null);
        }}
      />
      {choice === 'part' && (
        <>
          <AmountField
            label="What is left worth?"
            error={problem.at('left')}
            value={value}
            onChangeText={setValue}
            placeholder="e.g. 44560"
          />
          {left != null && left > 0 && !hideAmounts && (
            <View style={styles.chip}>
              <Chip
                label={`Use ${formatMoneyExact(left, account.currency)}`}
                active={value === String(left / 100)}
                onPress={() => setValue(String(left / 100))}
              />
            </View>
          )}
          {heldUnits != null && (
            <>
              <AmountField
                label="Units left"
                error={problem.at('units')}
                places={4}
                value={units}
                onChangeText={setUnits}
                placeholder={`You had ${heldUnits}`}
              />
              <Text style={styles.hint}>Not sure? Leave it blank and the old count is cleared.</Text>
            </>
          )}
        </>
      )}
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    lead: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
      marginBottom: 12,
    },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      marginBottom: 8,
    },
    chip: { flexDirection: 'row', marginBottom: theme.space.group },
  })
);
