import { useState } from 'react';
import { View } from 'react-native';
import { AmountField } from '@/components/AmountField';
import { SettingsRow } from '@/components/SettingsRow';
import { screenStyles as h } from '@/components/screenStyles';
import { useUnlockToReveal } from '@/hooks/useUnlockToReveal';

/**
 * An amount box whose saved figure "Hide amounts" is hiding. With App lock on it stays masked until a tap unlocks it;
 * a form saved without unlocking keeps the amount it had.
 */
export function PrivateAmountField({
  sensitive,
  label,
  ...field
}: {
  /** Whether the amount it opened with is a hidden one. */
  sensitive: boolean;
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  const { guarded, reveal } = useUnlockToReveal();
  const [shown, setShown] = useState(false);
  if (!sensitive || !guarded || shown) return <AmountField label={label} {...field} />;
  return (
    <View style={[h.card, h.cardInSheet]}>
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
