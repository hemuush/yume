import { Pressable, View } from 'react-native';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { categoryTone } from '@/lib/categoryTone';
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

/** Accounts as rows with their kind and balance, ruled apart, the picked one ticked: Add's account sheets. */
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
      {accounts.map((a, i) => {
        const on = a.id === activeId;
        const typeLabel = accountTypeLabel(a);
        return (
          <View key={a.id}>
            {i > 0 && <View style={styles.pickDivider} />}
            <Pressable
              onPress={() => {
                haptics.tap();
                onPick(a.id);
              }}
              style={withPressedTint(accent, [styles.pickRow, stacked && styles.pickRowStacked])}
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
              <View style={styles.transferIcon}>
                <CategoryGlyph
                  name={accountIcon(a.type, a.investment)}
                  size={19}
                  color={categoryTone(accountHue(a.type, accent))?.glyph ?? theme.colors.ink}
                />
              </View>
              <View style={styles.transferMid}>
                <Text style={styles.transferName} numberOfLines={stacked ? undefined : 1}>
                  {a.name}
                </Text>
                <Text style={styles.pickSub} numberOfLines={stacked ? undefined : 1}>
                  {typeLabel}
                </Text>
              </View>
              <Amount
                minor={a.currentBalanceMinor}
                currency={a.currency}
                sensitive={a.type === 'savings'}
                style={styles.pickAmount}
              />
              <View style={styles.pickTick}>
                {on && <Feather name="check" size={18} color={theme.colors.today} />}
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
