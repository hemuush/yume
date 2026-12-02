import { memo } from 'react';
import { View, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { usePrivacy } from '@/theme/PrivacyContext';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { theme } from '@/constants/theme';
import { accountTypeLabel, accountIcon, accountHue } from '@/lib/account';
import { categoryTone } from '@/lib/categoryTone';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';

/** Accounts shown in the row; the rest are one tap away under "View all". */
const PREVIEW_ACCOUNTS = 8;
// Two and a half tiles show at any screen width, so the next one always peeks in and the strip reads as scrollable.
const VISIBLE_TILES = 2.6;
const MIN_TILE_WIDTH = 124;
const MAX_TILE_WIDTH = 164;
const TILE_GAP = 10;

/**
 * Home's account tiles, opened from the accounts line: a row you swipe sideways (everyday accounts first, then
 * savings), each with its own currency and savings privacy, ending in an "Add account" tile. A tile opens that
 * account's summary (its month, recent entries, a card's bill and Pay, Invest and Withdraw, See all).
 */
export function HomeAccountStrip({
  accounts,
  onOpenAccount,
  onAddAccount,
}: {
  accounts: Account[];
  onOpenAccount: (account: Account) => void;
  onAddAccount: () => void;
}) {
  const { accent } = useAccent();
  const { hideAmounts } = usePrivacy();
  const { fontScale, width: screenWidth } = useWindowDimensions();
  // A masked account always gets the same treatment, regardless of its balance. Other accounts below 50 paise
  // round to ₹0 and remain available under "View all".
  const held = accounts.filter(
    (a) => (hideAmounts && a.type === 'savings') || Math.abs(a.currentBalanceMinor) >= 50
  );
  const savings = held.filter((a) => a.type === 'savings');
  const everyday = held.filter((a) => a.type !== 'savings');
  const preview = [...everyday, ...savings].slice(0, PREVIEW_ACCOUNTS);
  // Bigger text needs a wider tile for a balance to stay on one line.
  const fit = (screenWidth - 16 - TILE_GAP * 2) / VISIBLE_TILES;
  const baseWidth = Math.min(MAX_TILE_WIDTH, Math.max(MIN_TILE_WIDTH, fit));
  const width = Math.round(baseWidth * Math.min(1.3, Math.max(1, fontScale)));
  return (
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
        <Text style={styles.addText}>Add</Text>
      </Pressable>
    </ScrollView>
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
  const isOwed = a.currentBalanceMinor < 0 && !(hideAmounts && a.type === 'savings');

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onOpen(a);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${a.name}, ${accountTypeLabel(a)}. Open summary`}
      style={withPressedTint(accent, [styles.tile, { width }])}
    >
      <View style={styles.tileHead}>
        <View style={[styles.iconChip, tone && { backgroundColor: tone.fill }]}>
          <CategoryGlyph name={icon} size={13} color={tone?.glyph ?? hue} />
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {a.name}
        </Text>
      </View>
      <Amount
        minor={a.currentBalanceMinor}
        currency={a.currency}
        sensitive={a.type === 'savings'}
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
      minHeight: 60,
      paddingVertical: 8,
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
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0.1,
      color: theme.colors.textSecondary,
    },
    balance: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 22,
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
    },
  })
);
