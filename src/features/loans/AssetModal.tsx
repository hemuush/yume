import { useSaveOnce } from '@/hooks/useSaveOnce';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { updateLoanAsset } from '@/db/loans';
import { toWholeMinor, formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { Loan } from '@/types';
import { FormInput } from '@/components/FormInput';
import { AmountField } from '@/components/AmountField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ModalSheet, SheetLink } from '@/components/ModalSheet';
import { useFieldError } from '@/hooks/useFieldError';
import { FormError } from '@/components/FormError';
import { modalFooterStyles as f } from '@/constants/theme';
import { styles } from './loans.styles';
import { errorMessage } from '@/lib/errorMessage';

export function AssetModal({
  loan,
  onClose,
  backLabel,
  onDone,
}: {
  loan: Loan;
  onClose: () => void;
  backLabel?: string;
  onDone: () => void;
}) {
  const runAction = useSaveOnce(async (action: () => Promise<void>) => {
    await action();
  });
  const [label, setLabel] = useState(loan.assetLabel ?? '');
  const [value, setValue] = useState(loan.assetValueMinor ? String(loan.assetValueMinor / 100) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = useFieldError<'value'>(error, setError);

  const submit = () =>
    runAction(async () => {
      setError(null);
      // Value is optional (record "this loan financed my Home" now, estimate later) and validated only when
      // provided; equity math in Reports/Profile treats "no value" as "not tracked" until one is set.
      let valueMinor: number | null = null;
      if (value.trim()) {
        valueMinor = toWholeMinor(Number(value));
        if (!Number.isFinite(valueMinor) || valueMinor <= 0) {
          problem.fail('value', 'Enter a valid current value, or leave it blank for now');
          return;
        }
      }
      setSaving(true);
      try {
        await updateLoanAsset(loan.id, { assetLabel: label.trim() || 'Asset', assetValueMinor: valueMinor });
        onDone();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  const stopTracking = () =>
    runAction(async () => {
      setError(null);
      setSaving(true);
      try {
        await updateLoanAsset(loan.id, { assetLabel: null, assetValueMinor: null });
        onDone();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setSaving(false);
      }
    });

  return (
    <ModalSheet
      backLabel={backLabel}
      dismissible={!saving}
      visible
      onClose={onClose}
      variant="center"
      title="Loan asset"
      footer={
        <View style={f.footerCol}>
          <FormError message={problem.rest} />
          <PrimaryButton
            loading={saving}
            title={saving ? 'Saving…' : 'Save'}
            onPress={submit}
            disabled={saving}
          />
        </View>
      }
    >
      <FormInput
        label="What is it?"
        value={label}
        onChangeText={setLabel}
        maxLength={80}
        placeholder="e.g. Home, Car"
      />
      <AmountField
        label="Worth now (optional)"
        error={problem.at('value')}
        value={value}
        onChangeText={setValue}
        placeholder="e.g. 3500000"
      />
      <Text style={styles.hintText}>
        Its value counts toward your net worth, less the{' '}
        {formatMoney(roundedMinor(loan.outstandingPrincipalMinor))} still owed.
      </Text>
      {(!!loan.assetLabel || loan.assetValueMinor != null) && (
        <SheetLink label="Stop tracking this asset" onPress={stopTracking} disabled={saving} />
      )}
    </ModalSheet>
  );
}
