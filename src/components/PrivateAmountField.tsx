import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { SettingsRow } from '@/components/SettingsRow';
import { fieldStyles } from '@/components/fieldStyles';
import { useUnlockToReveal } from '@/hooks/useUnlockToReveal';
import { themedStyles } from '@/theme/themedStyles';

/**
 * An amount box whose saved figure "Hide amounts" is hiding. With App lock on it stays masked until a tap unlocks it;
 * a form saved without unlocking keeps the amount it had.
 */
export function PrivateAmountField({
  sensitive,
  label,
  ...field
}: Omit<ComponentProps<typeof AmountField>, 'label'> & {
  /** Whether the amount it opened with is a hidden one. */
  sensitive: boolean;
  label: string;
}) {
  const { guarded, reveal } = useUnlockToReveal();
  const [shown, setShown] = useState(false);
  if (!sensitive || !guarded || shown) return <AmountField label={label} {...field} />;
  return (
    <View style={[fieldStyles.box, styles.field]}>
      <SettingsRow
        compact
        icon="eye-off-outline"
        label={label}
        sub="Unlock to see or change"
        value="••••"
        onPress={async () => {
          if (await reveal()) setShown(true);
        }}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    field: { marginBottom: 12 },
  })
);
