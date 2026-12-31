import { Pressable, View } from 'react-native';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { categoryTone } from '@/lib/categoryTone';
import { Amount } from '@/components/Amount';
import { accountHue, accountIcon } from '@/lib/account';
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
      <View style={styles.transferIcon}>
        <CategoryGlyph
          name={account ? accountIcon(account.type, account.investment) : 'bank-outline'}
          size={19}
          color={
            account
              ? (categoryTone(accountHue(account.type, accent))?.glyph ?? theme.colors.ink)
              : theme.colors.textSecondary
          }
        />
      </View>
      <View style={styles.transferMid}>
        <Text style={styles.transferName} numberOfLines={stacked ? undefined : 1}>
          {account ? account.name : 'Pick an account'}
        </Text>
        <Text style={styles.transferSub} numberOfLines={stacked ? undefined : 1}>
          <Text>{label}</Text>
          {account && (
            <>
              {' · '}
              <Amount
                minor={account.currentBalanceMinor}
                currency={account.currency}
                sensitive={account.type === 'savings'}
              />
            </>
          )}
        </Text>
      </View>
      <Feather name="chevron-right" size={15} color={theme.colors.textSecondary} />
    </Pressable>
  );
}
