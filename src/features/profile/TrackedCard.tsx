import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { haptics } from '@/lib/haptics';
import { pushOnce } from '@/lib/pushOnce';
import { Collapsible } from '@/components/Collapsible';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { formatMaskableMoney, formatMoney } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

/** "+₹1,600" / "−₹23,18,958" / "₹0": a true minus sign, and a plus for the lines of a sum. */
function signedMoney(minor: number, plus = true, masked = false, currency?: string): string {
  if (masked) return formatMaskableMoney(0, { currency, masked: true });
  return `${minor < 0 ? '−' : plus && minor > 0 ? '+' : ''}${formatMoney(Math.abs(minor), currency)}`;
}

function SumLine({ color, label, text }: { color: string; label: string; text: string }) {
  return (
    <View style={styles.sumLine}>
      <View style={[styles.sumKey, { backgroundColor: chartColor(color) }]} />
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={styles.sumValue}>{text}</Text>
    </View>
  );
}

/**
 * The tracked balance, one line until opened: accounts + loans + friends as the sum it is, with a note about
 * loans with no asset value counted. Amounts including savings are masked while those are hidden.
 */
export function TrackedCard({
  totalMinor,
  accountsMinor,
  loansMinor,
  peopleMinor,
  accountsLabel,
  showLoans,
  showPeople,
  untrackedAssetLoan,
  hasLoans,
  masked,
  currency,
}: {
  totalMinor: number;
  accountsMinor: number;
  loansMinor: number;
  peopleMinor: number;
  accountsLabel: string;
  showLoans: boolean;
  showPeople: boolean;
  untrackedAssetLoan: boolean;
  hasLoans: boolean;
  masked: boolean;
  /** The currency every figure here is in (the app's default); falls back to it when omitted. */
  currency?: string;
}) {
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  const { secondary } = useAccent();
  return (
    <View style={styles.card}>
      <Pressable
        style={withPressedTint(secondary, styles.head)}
        onPressIn={() => setWarm(true)}
        onPress={() => {
          haptics.tap();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Tracked balance, ${signedMoney(totalMinor, false, masked, currency)}, after loans and friends`}
      >
        <View style={styles.headText}>
          <Text style={styles.label}>Tracked balance</Text>
          <Text style={styles.headSub}>after loans and friends</Text>
        </View>
        <Text
          style={[styles.value, !masked && totalMinor < 0 && { color: theme.colors.expenseText }]}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          numberOfLines={2}
        >
          {signedMoney(totalMinor, false, masked, currency)}
        </Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.textSecondary} />
      </Pressable>
      <Collapsible open={open} warm={warm} estimate={200}>
        {() => (
          <View>
            <View style={styles.sumLines}>
              <SumLine
                color={secondary}
                label={accountsLabel}
                text={signedMoney(accountsMinor, true, masked, currency)}
              />
              {showLoans && (
                <SumLine
                  color={theme.colors.idGoldDeep}
                  label="Loans"
                  text={signedMoney(loansMinor, true, false, currency)}
                />
              )}
              {showPeople && (
                <SumLine
                  color={theme.colors.idCoralDeep}
                  label="Friends & family"
                  text={signedMoney(peopleMinor, true, false, currency)}
                />
              )}
              <View style={styles.sumTotal}>
                <Text style={styles.sumTotalLabel}>Tracked balance</Text>
                <Text style={styles.sumValue}>{signedMoney(totalMinor, false, masked, currency)}</Text>
              </View>
            </View>
            {untrackedAssetLoan ? (
              <Pressable
                style={withPressedTint(secondary, styles.hint)}
                onPress={() => pushOnce('/loans')}
                accessibilityRole="button"
                accessibilityLabel="Loans count only as money owed. Open loans to add the value of something one paid for"
              >
                <MaterialCommunityIcons name="home-outline" size={16} color={theme.colors.warnInk} />
                <Text style={styles.hintText}>
                  Loans count only as money owed. If one paid for something you own, like a home, add its
                  value on the loan.
                </Text>
                <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
              </Pressable>
            ) : (
              hasLoans && (
                <View style={styles.hint}>
                  <MaterialCommunityIcons
                    name="information-outline"
                    size={16}
                    color={theme.colors.textMuted}
                  />
                  <Text style={styles.hintText}>
                    A loan with an asset value counts that value, less what you owe.
                  </Text>
                </View>
              )
            )}
          </View>
        )}
      </Collapsible>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
      paddingVertical: 8,
      minHeight: 56,
    },
    headText: {
      flexGrow: 1,
      flexShrink: 1,
      // minWidth, not only a basis: Yoga gives the one flexible child of a row a basis of 0, so the row never wrapped.
      flexBasis: 116,
      minWidth: 116,
    },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    headSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    value: {
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      flexShrink: 1,
    },
    // The sum: each part, then a rule and the total.
    sumLines: { paddingTop: 4, paddingBottom: 12, gap: 8 },
    sumLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    sumKey: { width: 6, height: 6, borderRadius: 3 },
    sumLabel: {
      flexGrow: 1,
      flexBasis: 100,
      minWidth: 100,
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    sumValue: {
      maxWidth: '100%',
      fontVariant: ['tabular-nums'],
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    sumTotal: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      paddingTop: 7,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    sumTotalLabel: {
      flexGrow: 1,
      flexBasis: 110,
      minWidth: 110,
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    hint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingVertical: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    hintText: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
  })
);
