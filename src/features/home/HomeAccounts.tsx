import { memo } from 'react';
import { View, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { usePrivacy } from '@/theme/PrivacyContext';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { accountTypeLabel, accountIcon, accountHue } from '@/lib/account';
import { categoryTone } from '@/lib/categoryTone';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import { Section } from '@/components/Section';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';
import { useContentWidth } from '@/components/ColumnFrame';

/** Accounts shown in the row; the rest are one tap away under "View all". */
const PREVIEW_ACCOUNTS = 8;
// Two and a half tiles show at any screen width, so the next one always peeks in and the strip reads as scrollable.
const VISIBLE_TILES = 2.6;
const MIN_TILE_WIDTH = 124;
const MAX_TILE_WIDTH = 164;
const IN_HAND_TYPES = new Set<Account['type']>(['bank', 'cash', 'wallet']);
const TILE_GAP = 10;

/**
 * A row of account tiles you swipe sideways (everyday accounts first, then savings), each with its own currency
 * and savings privacy, ending in an "Add account" tile.
 */
export function HomeAccounts({
  accounts,
  currency,
  onOpenAccounts,
  onOpenAccount,
  onAddAccount,
}: {
  accounts: Account[];
  /** The default currency: the heading's in-hand total counts only everyday accounts held in it. */
  currency?: string;
  onOpenAccounts: () => void;
  onOpenAccount: (account: Account) => void;
  onAddAccount: () => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const { fontScale } = useWindowDimensions();
  const screenWidth = useContentWidth();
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
          <Text style={styles.freshBig}>Add your first account</Text>
          <Text style={styles.freshSub}>Start with a bank account, cash or a wallet.</Text>
        </View>
      </Pressable>
    );
  }
  // A masked account always gets the same treatment, regardless of its balance. Other accounts below 50 paise
  // round to ₹0 and remain available under "View all".
  const held = accounts.filter(
    (a) => (hideAmounts && a.type === 'savings') || Math.abs(a.currentBalanceMinor) >= 50
  );
  const savings = held.filter((a) => a.type === 'savings');
  const everyday = held.filter((a) => a.type !== 'savings');
  const preview = [...everyday, ...savings].slice(0, PREVIEW_ACCOUNTS);
  // Money you can reach today: bank, cash and wallet balances in the default currency. Savings, investments
  // and cards stay out, so the line never reveals a hidden savings figure.
  const inHand = accounts.filter(
    (a) =>
      IN_HAND_TYPES.has(a.type) && !a.investment && a.currency === currency && a.currentBalanceMinor >= 50
  );
  const inHandLine =
    currency && inHand.length > 0
      ? `${formatMoney(
          inHand.reduce((sum, a) => sum + a.currentBalanceMinor, 0),
          currency
        )} in everyday accounts`
      : undefined;
  // Bigger text needs a wider tile for a balance to stay on one line.
  const fit = (screenWidth - 16 - TILE_GAP * 2) / VISIBLE_TILES;
  const baseWidth = Math.min(MAX_TILE_WIDTH, Math.max(MIN_TILE_WIDTH, fit));
  const width = Math.round(baseWidth * Math.min(1.5, Math.max(1, fontScale)));
  return (
    <Section
      compact
      title="Your accounts"
      subtitle={inHandLine}
      onSeeAll={onOpenAccounts}
      actionLabel="View all"
    >
      <ScrollView
        horizontal
        style={styles.strip}
        nestedScrollEnabled
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + TILE_GAP}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={styles.row}
      >
        {preview.map((a) => (
          <AccountTile key={a.id} account={a} width={width} accent={accent} onOpen={onOpenAccount} />
        ))}
        <Pressable
          onPress={() => {
            haptics.tap();
            onAddAccount();
          }}
          accessibilityRole="button"
          accessibilityLabel="Add an account"
          style={withPressed([styles.tile, styles.addTile, { width: Math.round(width * 0.72) }])}
        >
          <View style={styles.addIconCircle}>
            <Feather name="plus" size={15} color={theme.colors.textPrimary} />
          </View>
          <Text style={styles.addText}>Add account</Text>
        </Pressable>
      </ScrollView>
    </Section>
  );
}

/** One tile, memoised so scrolling the row re-renders none of them. */
const AccountTile = memo(function AccountTile({
  account: a,
  width,
  accent,
  onOpen,
}: {
  account: Account;
  width: number;
  accent: string;
  onOpen: (account: Account) => void;
}) {
  const icon = accountIcon(a.type, a.investment);
  const hue = accountHue(a.type, accent);
  // A pale wash with a deep glyph of the same hue, as on the category tiles: the bare hue was too faint to see on white.
  const tone = categoryTone(hue);
  const { hideAmounts } = usePrivacy();
  const typeLabel = accountTypeLabel(a);
  const sensitive = a.type === 'savings';
  const masked = hideAmounts && sensitive;
  const isOwed = a.currentBalanceMinor < 0 && !masked;
  const balanceLabel = masked ? 'Balance hidden' : formatMoney(a.currentBalanceMinor, a.currency);

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onOpen(a);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${a.name}, ${typeLabel}, ${balanceLabel}. Open summary`}
      style={withPressedTint(accent, [styles.tile, { width }])}
    >
      <View style={styles.tileHead}>
        <View style={[styles.iconChip, tone && { backgroundColor: tone.fill }]}>
          <CategoryGlyph name={icon} size={13} color={tone?.glyph ?? hue} />
        </View>
        <Text style={styles.name} numberOfLines={2}>
          {a.name}
        </Text>
      </View>
      <Text style={styles.type} numberOfLines={1}>
        {typeLabel}
      </Text>
      <Amount
        minor={a.currentBalanceMinor}
        currency={a.currency}
        sensitive={sensitive}
        style={[styles.balance, isOwed && styles.balanceOwed]}
        numberOfLines={1}
        adjustsFontSizeToFit
      />
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    // A horizontally-scrolling strip of modern cards with gentle gaps between them.
    strip: { overflow: 'visible' },
    row: { paddingHorizontal: 16, gap: TILE_GAP },
    tile: {
      minHeight: 76,
      paddingVertical: 10,
      paddingHorizontal: 12,
      justifyContent: 'center',
      gap: 4,
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    tileHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    iconChip: {
      width: 22,
      height: 22,
      borderRadius: 7,
      backgroundColor: theme.colors.home.control,
      alignItems: 'center',
      justifyContent: 'center',
    },
    name: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 16,
      letterSpacing: 0.1,
      color: theme.colors.textPrimary,
    },
    type: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      textTransform: 'capitalize',
      color: theme.colors.textSecondary,
    },
    balance: {
      fontFamily: theme.font.bodyBold,
      fontSize: 19,
      lineHeight: 24,
      letterSpacing: -0.3,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    balanceOwed: { color: theme.colors.expenseText },
    addTile: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.colors.home.control,
      borderStyle: 'dashed',
      borderColor: theme.colors.home.edge,
    },
    addIconCircle: {
      width: 28,
      height: 28,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    addText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    wrap: { marginHorizontal: 16 },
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
