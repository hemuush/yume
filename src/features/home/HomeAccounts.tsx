import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { accountIcon, accountHue } from '@/lib/account';
import { categoryTone } from '@/lib/categoryTone';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import { SCREEN } from '@/components/screenStyles';
import type { Account } from '@/types';
import { HomeAccountStrip } from './HomeAccountStrip';
import { themedStyles } from '@/theme/themedStyles';

/** How many account marks the line shows before the count says the rest. */
const MARKS = 4;
const IN_HAND_TYPES = new Set<Account['type']>(['bank', 'cash', 'wallet']);

/**
 * Home's accounts as one line: what is in hand (bank, cash and wallet balances in the default currency) and how many
 * accounts there are, with a mark for each of the first few. Tapping it opens the account tiles in place (each opens
 * its summary: the month, recent entries, a card's bill and Pay, Invest and Withdraw); Manage accounts opens Profile.
 * With no account yet it is the "fresh start" card that adds the first.
 */
export function HomeAccounts({
  accounts,
  currency,
  onOpenAccounts,
  onOpenAccount,
  onAddAccount,
}: {
  accounts: Account[];
  /** The default currency: the in-hand total counts only everyday accounts held in it. */
  currency?: string;
  /** Manage accounts: every account, archived ones too, in Profile. */
  onOpenAccounts: () => void;
  /** A tile: that account's summary. */
  onOpenAccount: (account: Account) => void;
  onAddAccount: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { accent } = useAccent();
  if (accounts.length === 0) {
    return (
      <Pressable
        onPress={() => {
          haptics.tap();
          onAddAccount();
        }}
        style={withPressed(styles.wrap)}
        accessibilityRole="button"
        accessibilityLabel="Add an account"
      >
        <View style={styles.fresh}>
          <View style={styles.freshHead}>
            <View style={styles.freshHeadLeft}>
              <View style={styles.freshIconChip}>
                <Feather name="credit-card" size={14} color={accent} />
              </View>
              <Text style={styles.freshTitle}>Your accounts</Text>
            </View>
            <View style={styles.freshAddPill}>
              <Feather name="plus" size={14} color={theme.colors.textSecondary} />
            </View>
          </View>
          <Text style={styles.freshBig}>A fresh start</Text>
          <Text style={styles.freshSub}>Add a bank account, cash or wallet to get started.</Text>
        </View>
      </Pressable>
    );
  }
  // Money you can reach today: bank, cash and wallet balances in the default currency. Savings, investments and
  // cards stay out, so the line never reveals a hidden savings figure. A balance under 50 paise rounds to ₹0 and is
  // not counted as money in hand.
  const inHand = accounts.filter(
    (a) =>
      IN_HAND_TYPES.has(a.type) && !a.investment && a.currency === currency && a.currentBalanceMinor >= 50
  );
  const inHandMinor = inHand.reduce((sum, a) => sum + a.currentBalanceMinor, 0);
  // Everyday accounts lead the marks, then savings; a hidden savings account still shows its mark, never its money.
  const ordered = [
    ...accounts.filter((a) => a.type !== 'savings'),
    ...accounts.filter((a) => a.type === 'savings'),
  ];
  const marks = ordered.slice(0, MARKS);
  const count = `${accounts.length} ${accounts.length === 1 ? 'account' : 'accounts'}`;
  const total = currency && inHand.length > 0 ? formatMoney(inHandMinor, currency) : null;
  return (
    <View>
      <Pressable
        onPress={() => {
          haptics.tap();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={
          total ? `${total} in hand across ${count}. Show accounts` : `${count}. Show accounts`
        }
        style={withPressedTint(accent, styles.line)}
      >
        <View style={styles.marks}>
          {marks.map((a, i) => {
            const hue = accountHue(a.type, accent);
            const tone = categoryTone(hue);
            return (
              <View
                key={a.id}
                style={[
                  styles.mark,
                  i > 0 && styles.markOverlap,
                  { backgroundColor: tone?.fill ?? theme.colors.home.control },
                ]}
              >
                <CategoryGlyph
                  name={accountIcon(a.type, a.investment)}
                  size={11}
                  color={tone?.glyph ?? hue}
                />
              </View>
            );
          })}
        </View>
        <Text style={styles.text} numberOfLines={1}>
          {total ? (
            <>
              <Text style={styles.total}>{total}</Text> in hand · {count}
            </>
          ) : (
            count
          )}
        </Text>
        <Feather
          name={open ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={theme.colors.home.secondaryText}
        />
      </Pressable>
      {open && (
        <View style={styles.open}>
          <HomeAccountStrip accounts={accounts} onOpenAccount={onOpenAccount} onAddAccount={onAddAccount} />
          <Pressable
            onPress={onOpenAccounts}
            accessibilityRole="button"
            accessibilityLabel="Manage accounts"
            style={withPressed(styles.manage)}
          >
            <Text style={styles.manageText}>Manage accounts</Text>
            <Feather name="chevron-right" size={14} color={theme.colors.link} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    line: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
      minHeight: 48,
      borderRadius: theme.radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    marks: { flexDirection: 'row' },
    mark: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: theme.colors.home.background,
    },
    markOverlap: { marginLeft: -8 },
    open: { marginTop: 10 },
    manage: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      minHeight: 44,
      marginHorizontal: SCREEN.gutter + 4,
    },
    manageText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    text: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.body,
      fontSize: 14,
      color: theme.colors.home.secondaryText,
    },
    total: { fontFamily: theme.font.bodyBold, color: theme.colors.ink, fontVariant: ['tabular-nums'] },
    wrap: { marginHorizontal: SCREEN.gutter, marginTop: 10 },
    fresh: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      padding: 16,
      gap: 6,
      shadowColor: theme.colors.ink,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.04,
      shadowRadius: 6,
      elevation: 1,
    },
    freshHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    freshHeadLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    freshIconChip: {
      width: 26,
      height: 26,
      borderRadius: 8,
      backgroundColor: theme.colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    freshTitle: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    freshAddPill: {
      width: 26,
      height: 26,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    freshBig: {
      fontFamily: theme.font.roundedBold,
      fontSize: 19,
      lineHeight: 24,
      letterSpacing: -0.3,
      color: theme.colors.textPrimary,
    },
    freshSub: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textMuted,
    },
  })
);
