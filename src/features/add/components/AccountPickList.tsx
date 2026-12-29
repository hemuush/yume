import { Pressable, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { McIconName } from '@/components/iconName';
import { Amount } from '@/components/Amount';
import { accountHue, accountIcon, accountTypeLabel } from '@/lib/account';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { Account } from '@/types';
import { styles } from '@/features/add/add.styles';
import { formatMaskableMoney } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';

/** Accounts as rows with their kind and balance, the picked one outlined: Add's account sheets. */
export function AccountPickList({
  accounts,
  activeId,
  onPick,
}: {
  accounts: Account[];
  activeId: string | null;
  onPick: (id: string) => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  return (
    <View style={styles.pickList}>
      {accounts.map((a) => {
        const on = a.id === activeId;
        const typeLabel = accountTypeLabel(a);
        return (
          <Pressable
            key={a.id}
            onPress={() => {
              haptics.tap();
              onPick(a.id);
            }}
            style={withPressedTint(accent, [styles.pickRow, on && styles.selectedControl])}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${a.name}, ${typeLabel.replaceAll(' · ', ', ')}`}
            accessibilityValue={{
              text: formatMaskableMoney(a.currentBalanceMinor, {
                currency: a.currency,
                masked: hideAmounts && a.type === 'savings',
              }),
            }}
          >
            <View style={[styles.transferIcon, { backgroundColor: accountHue(a.type, accent) }]}>
              <MaterialCommunityIcons
                name={accountIcon(a.type, a.investment) as McIconName}
                size={18}
                color={theme.colors.onFlat}
              />
            </View>
            <View style={styles.transferMid}>
              <Text style={styles.transferName} numberOfLines={stacked ? undefined : 1}>
                {a.name}
              </Text>
              <Text style={[styles.pickSub, on && styles.pickSubOn]} numberOfLines={stacked ? undefined : 1}>
                {typeLabel} ·{' '}
                <Amount
                  minor={a.currentBalanceMinor}
                  currency={a.currency}
                  sensitive={a.type === 'savings'}
                  style={[styles.pickSub, on && styles.pickSubOn]}
                />
              </Text>
            </View>
            {on && <Feather name="check" size={18} color={theme.colors.ink} />}
          </Pressable>
        );
      })}
    </View>
  );
}
