import { Pressable, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { McIconName } from '@/components/iconName';
import { Amount } from '@/components/Amount';
import { accountBadgeColor, accountIcon } from '@/lib/account';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { Account } from '@/types';
import { styles } from '@/features/add/add.styles';
import { formatMaskableMoney } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { useStacked } from '@/hooks/useStacked';
import { usePrivacy } from '@/theme/PrivacyContext';

export function TransferCard({
  label,
  account,
  onPress,
}: {
  label: string;
  account?: Account;
  onPress: () => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  return (
    <Pressable
      onPress={onPress}
      style={withPressedTint(accent, styles.transferCard)}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${account ? account.name : 'pick an account'}. Change`}
      accessibilityValue={
        account && {
          text: formatMaskableMoney(account.currentBalanceMinor, {
            currency: account.currency,
            masked: hideAmounts && account.type === 'savings',
          }),
        }
      }
    >
      <View
        style={[
          styles.transferIcon,
          { backgroundColor: account ? accountBadgeColor(account.type, accent) : theme.colors.surfaceAlt },
        ]}
      >
        <MaterialCommunityIcons
          name={(account ? accountIcon(account.type, account.investment) : 'bank-outline') as McIconName}
          size={18}
          color={account ? theme.colors.onFlat : theme.colors.textSecondary}
        />
      </View>
      <View style={styles.transferMid}>
        <Text style={styles.transferLabel}>{label}</Text>
        <Text style={styles.transferName} numberOfLines={stacked ? undefined : 1}>
          {account ? account.name : 'Pick an account'}
        </Text>
        {account && (
          <Amount
            minor={account.currentBalanceMinor}
            currency={account.currency}
            sensitive={account.type === 'savings'}
            style={styles.transferBal}
            numberOfLines={1}
          />
        )}
      </View>
      <Feather name="chevron-down" size={16} color={theme.colors.textMuted} />
    </Pressable>
  );
}
