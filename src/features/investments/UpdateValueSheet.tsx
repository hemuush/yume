import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useEffect, useEffectEvent, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { ModalSheet, SheetFooter } from '@/components/ModalSheet';
import { DraftCard } from '@/components/DraftCard';
import { AmountField } from '@/components/AmountField';
import { PrivateAmountField } from '@/components/PrivateAmountField';
import { useUnlockToReveal } from '@/hooks/useUnlockToReveal';
import { DateField } from '@/components/DateField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useUndoToast } from '@/components/UndoToast';
import { showAlert } from '@/components/AppDialog';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { theme, modalFooterStyles as f } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { accountHue, accountIcon } from '@/lib/account';
import { formatMaskableMoney, inputMinor, toMinor } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import { shade } from '@/lib/color';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { gainLabel, estimatedValue } from '@/lib/investment';
import { plural } from '@/lib/plural';
import { addValuation, updateValuation, deleteValuation, restoreValuation, Valuation } from '@/db/valuations';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Records what a tracked account is worth now, or edits/deletes an earlier update. The estimate chip is the
 * last update plus whatever moved since, so a month with no news is one tap.
 */
export function UpdateValueSheet({
  account,
  valuation,
  visible,
  onClose,
  backLabel,
  onSaved,
  onDeleted,
}: {
  account: Account;
  /** An earlier update being edited; omitted when adding a new one. */
  valuation?: Valuation | null;
  visible: boolean;
  onClose: () => void;
  backLabel?: string;
  onSaved: () => void;
  /** After a delete, once the undo toast is up — the caller closes whatever sits behind this sheet. */
  onDeleted: () => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const { guarded, reveal } = useUnlockToReveal();
  const { show: showUndo } = useUndoToast();
  const inv = account.investment;
  const today = toLocalIsoDate(new Date());
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [value, setValue] = useState('');
  const [date, setDate] = useState(today);
  const [units, setUnits] = useState('');
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'value'>(error, setError);

  // The form starts fresh at each opening (or for another valuation); `today` only matters at open.
  const resetForm = useEffectEvent(() => {
    setValue(valuation ? String(valuation.valueMinor / 100) : '');
    setDate(valuation ? valuation.date : today);
    setUnits(account.investment?.units != null ? String(account.investment.units) : '');
    setPrice('');
    setError(null);
  });
  useEffect(() => {
    if (!visible) return;
    resetForm();
  }, [visible, valuation?.id]);

  if (!inv) return null;
  const masked = hideAmounts;
  const money = (minor: number) => formatMaskableMoney(minor, { currency: account.currency, masked });
  const typed = inputMinor(value);
  const growth = !valuation && date === today ? estimatedValue(account, today) : null;
  const guess =
    !valuation && inv.valuedAt && date === today ? (growth?.valueMinor ?? account.currentBalanceMinor) : null;
  // More taken out than the last update said it was worth: below zero is no value to offer.
  const estimate = guess != null && guess >= 0 ? guess : null;
  // Funds and shares: units you hold times today's price. Deposits and provident funds have the estimate instead.
  const priced = inv.kind !== 'fixed_deposit' && inv.kind !== 'ppf_epf';
  // Only the latest value changes the units on the account (see db/valuations).
  const pastValue = !!inv.valuedAt && date < inv.valuedAt;
  const unitsNum = Number(units);
  const priceNum = Number(price);
  const byPrice =
    priced && unitsNum > 0 && priceNum > 0 && Number.isFinite(unitsNum * priceNum)
      ? Math.round(unitsNum * priceNum * 100)
      : null;
  const sinceMinor = inv.lastValueMinor != null ? account.currentBalanceMinor - inv.lastValueMinor : 0;
  // Money moved since the units were typed in bought or sold some: the old count no longer gives today's value.
  const staleUnits =
    priced && !valuation && inv.units != null && sinceMinor !== 0 && unitsNum === inv.units
      ? `These are the units from before the ${money(Math.abs(sinceMinor))} you ${sinceMinor > 0 ? 'put in' : 'took out'} since. Change them to what you hold now.`
      : null;

  // The gain after this value, for a value as of today: what it is worth now,
  // plus what was taken out, minus what went in.
  const newGain = typed > 0 && date === today ? typed + inv.takenOutMinor - inv.investedMinor : null;
  const before = gainLabel(inv, { currency: account.currency, masked, moneyOnly: true });
  const after =
    newGain == null
      ? null
      : gainLabel(
          { gainMinor: newGain, investedMinor: inv.investedMinor },
          { currency: account.currency, masked }
        );

  const submit = () =>
    runAction(async () => {
      setError(null);
      // Units and a price with no value typed: what they come to is the value.
      const valueMinor =
        !value.trim() && byPrice != null ? byPrice : toMinor(value.trim() ? Number(value) : NaN);
      if (!Number.isFinite(valueMinor) || valueMinor < 0) {
        problem.fail('value', 'Enter what it is worth');
        return;
      }
      setSaving(true);
      try {
        const input = {
          date,
          valueMinor,
          ...(priced && Number.isFinite(unitsNum) && unitsNum > 0 && unitsNum !== inv.units
            ? { units: unitsNum }
            : {}),
        };
        if (valuation) await updateValuation(valuation.id, input);
        else await addValuation(account.id, input);
        haptics.confirm();
        onSaved();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  const runRemove = () =>
    runAction(async () => {
      if (!valuation) return;
      setSaving(true);
      try {
        const snapshot = await deleteValuation(valuation.id);
        haptics.warn();
        onDeleted();
        showUndo('Deleted that value', async () => {
          await restoreValuation(snapshot);
          onSaved();
        });
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  const remove = () =>
    showAlert('Delete this value?', 'You can undo this right after.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void runRemove() },
    ]);

  return (
    <ModalSheet
      backLabel={backLabel}
      dismissible={!saving}
      title={valuation ? 'Edit value' : 'Update value'}
      visible={visible}
      onClose={onClose}
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <SheetFooter
            onDelete={valuation ? remove : undefined}
            deleteLabel="Delete this value"
            disabled={saving}
          >
            <PrimaryButton
              loading={saving}
              title={saving ? 'Saving…' : 'Save value'}
              onPress={submit}
              disabled={saving}
              style={f.footerBtn}
            />
          </SheetFooter>
        </View>
      }
    >
      <DraftCard
        hue={accountHue(account.type, accent)}
        icon={accountIcon(account.type, inv)}
        title={account.name}
        kicker="Investment"
        figure={money(account.currentBalanceMinor)}
        per="value now"
        meta={`Invested ${money(inv.investedMinor)}`}
      />
      <PrivateAmountField
        key={valuation?.id ?? 'new'}
        sensitive={!!valuation}
        label={
          date === today ? 'What is it worth today?' : `What was it worth on ${dayMonthMaybeYear(date)}?`
        }
        error={problem.at('value')}
        value={value}
        onChangeText={setValue}
        placeholder="e.g. 44560"
        autoFocus
      />
      {estimate != null && (
        <View style={styles.estimateRow}>
          <Pressable
            onPress={async () => {
              if (!guarded || (await reveal())) setValue(String(estimate / 100));
            }}
            hitSlop={8}
            style={({ pressed }) => [
              styles.estimateChip,
              { backgroundColor: shade(accent, 95) },
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Use the estimate ${money(estimate)}`}
          >
            <Text style={styles.estimateText}>Use {money(estimate)}</Text>
          </Pressable>
          <Text style={styles.estimateHint}>
            {growth
              ? `Your last update grown at ${growth.rateBp / 100}% a year for ${plural(growth.days, 'day')}${growth.matured ? ', to its maturity date' : ''}${sinceMinor > 0 ? `, plus the ${money(sinceMinor)} you’ve put in since` : sinceMinor < 0 ? `, minus the ${money(-sinceMinor)} you’ve taken out since` : ''}. An estimate: use your bank’s figure when you have it.`
              : sinceMinor > 0
                ? `Your last update plus the ${money(sinceMinor)} you’ve put in since.`
                : sinceMinor < 0
                  ? `Your last update minus the ${money(-sinceMinor)} you’ve taken out since.`
                  : 'Your last update. Nothing has moved since.'}
          </Text>
        </View>
      )}
      {priced && (
        <View style={styles.unitsBlock}>
          <View style={styles.unitsRow}>
            <View style={styles.unitsHalf}>
              <AmountField
                label="Units held"
                places={4}
                value={units}
                onChangeText={setUnits}
                placeholder="e.g. 123.4567"
              />
            </View>
            <View style={styles.unitsHalf}>
              <AmountField
                label="Price per unit"
                places={4}
                value={price}
                onChangeText={setPrice}
                placeholder="e.g. 362.45"
              />
            </View>
          </View>
          {byPrice != null ? (
            <Pressable
              onPress={() => setValue(String(byPrice / 100))}
              hitSlop={8}
              style={({ pressed }) => [
                styles.estimateChip,
                { backgroundColor: shade(accent, 95) },
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Use units times price, ${money(byPrice)}`}
            >
              <Text style={styles.estimateText}>Use {money(byPrice)}</Text>
            </Pressable>
          ) : (
            <Text style={styles.estimateHint}>
              {staleUnits ??
                (pastValue
                  ? 'Optional. The units you hold now stay as they are.'
                  : 'Optional. Units are remembered; change them when you buy or sell.')}
            </Text>
          )}
          {byPrice != null && staleUnits && <Text style={styles.estimateHint}>{staleUnits}</Text>}
        </View>
      )}
      <DateField label="As of" value={date} onChange={setDate} maxDate={today} pastFacing />
      {before != null && after != null && (
        <View style={styles.strip}>
          <Text style={styles.stripText}>
            Gain was {before}, becomes {after}
          </Text>
        </View>
      )}
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    estimateRow: { gap: 8, marginTop: -4, marginBottom: 14 },
    estimateChip: {
      alignSelf: 'flex-start',
      borderRadius: theme.radius.pill,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    pressed: { opacity: theme.opacity.pressed },
    estimateText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.textPrimary },
    estimateHint: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      lineHeight: 17,
    },
    unitsBlock: { gap: 8, marginBottom: 6 },
    // Side by side, wrapping to separate rows at large text.
    unitsRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
    unitsHalf: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
    strip: {
      backgroundColor: theme.colors.inkWash,
      borderRadius: theme.radius.lg,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginTop: 4,
    },
    stripText: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
  })
);
