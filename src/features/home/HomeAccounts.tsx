import { memo } from 'react';
import { View, Pressable, StyleSheet, Animated as CoreAnimated } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { usePrivacy } from '@/theme/PrivacyContext';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { accountTypeLabel, accountIcon } from '@/lib/account';
import { withPressed } from '@/lib/pressed';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { usePressScale } from '@/hooks/usePressScale';
import { HomeHead } from './HomeHead';
import { openingPart, useOpening } from './homeOpening';
import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import type { Account } from '@/types';
import { SCREEN } from '@/components/screenStyles';
import { themedValue } from '@/theme/themedStyles';
import { useAccountTileWidth, TILE_GAP, TILE_HEIGHT } from './useAccountTileWidth';

/** Accounts shown in the row; the rest are one tap away under "See all". */
const PREVIEW_ACCOUNTS = 8;
const AnimatedPressable = CoreAnimated.createAnimatedComponent(Pressable);
const IN_HAND_TYPES = new Set<Account['type']>(['bank', 'cash', 'wallet']);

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
  const width = useAccountTileWidth();
  // The tiles lean with the speed of the swipe and settle flat.
  const reduce = useReduceMotion();
  const offset = useSharedValue(0);
  const lean = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    const moved = event.contentOffset.x - offset.value;
    offset.value = event.contentOffset.x;
    if (reduce) return;
    const to = Math.max(-LEAN, Math.min(LEAN, moved * 1.6));
    lean.value = withSequence(withTiming(to, { duration: 70 }), withTiming(0, { duration: 320 }));
  });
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
  // round to ₹0 and remain available under "See all".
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
        )} in hand`
      : undefined;
  return (
    <View style={styles.section}>
      <HomeHead title="Accounts" action={inHandLine ?? 'See all'} onPress={onOpenAccounts} />
      <Animated.ScrollView
        horizontal
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.strip}
        nestedScrollEnabled
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + TILE_GAP}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={styles.row}
      >
        {preview.map((a, i) => (
          <AccountTile key={a.id} account={a} width={width} onOpen={onOpenAccount} order={i} lean={lean} />
        ))}
        <Pressable
          onPress={() => {
            haptics.tap();
            onAddAccount();
          }}
          accessibilityRole="button"
          accessibilityLabel="Add an account"
          style={withPressed([
            styles.tile,
            styles.addTile,
            { minHeight: TILE_HEIGHT, width: Math.round(width * 0.72) },
          ])}
        >
          <Feather name="plus" size={15} color={theme.colors.textPrimary} />
          <Text style={styles.addText}>Add account</Text>
        </Pressable>
      </Animated.ScrollView>
    </View>
  );
}

/** The furthest the tiles lean, in degrees. */
const LEAN = 16;

/** One account on a quiet white tile, memoised so scrolling the row re-renders none of them. */
const AccountTile = memo(function AccountTile({
  account: a,
  width,
  onOpen,
  order,
  lean,
}: {
  account: Account;
  width: number;
  onOpen: (account: Account) => void;
  /** Its place in the row. */
  order: number;
  /** How far the row leans with the swipe, in degrees. */
  lean: SharedValue<number>;
}) {
  const icon = accountIcon(a.type, a.investment);
  const { hideAmounts } = usePrivacy();
  const typeLabel = accountTypeLabel(a);
  const sensitive = a.type === 'savings';
  const masked = hideAmounts && sensitive;
  const balanceLabel = masked ? 'Balance hidden' : formatMoney(a.currentBalanceMinor, a.currency);
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.95);
  const clock = useOpening();
  const place = useAnimatedStyle(() => {
    const t = openingPart(clock.value, 420 + order * 90, 480);
    return {
      opacity: t,
      transform: [{ perspective: 520 }, { translateX: (1 - t) * 46 }, { rotateY: `${lean.value}deg` }],
    };
  });

  return (
    <Animated.View style={place}>
      <AnimatedPressable
        onPress={() => {
          haptics.tap();
          onOpen(a);
        }}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${a.name}, ${typeLabel}, ${balanceLabel}. Open summary`}
        style={[styles.tile, { width, minHeight: TILE_HEIGHT }, animatedStyle]}
      >
        <View style={styles.identity}>
          <CategoryGlyph name={icon} size={15} color={theme.colors.textSecondary} />
          <Text style={styles.name} numberOfLines={1}>
            {a.name}
          </Text>
        </View>
        <Amount
          minor={a.currentBalanceMinor}
          currency={a.currency}
          sensitive={sensitive}
          style={styles.balance}
          numberOfLines={1}
          adjustsFontSizeToFit
        />
      </AnimatedPressable>
    </Animated.View>
  );
});

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    section: { gap: 9, marginTop: 23 },
    strip: { overflow: 'visible' },
    row: { paddingHorizontal: SCREEN.gutter, columnGap: TILE_GAP },
    tile: {
      paddingHorizontal: 14,
      paddingVertical: 11,
      justifyContent: 'center',
      gap: 1,
      borderRadius: 22,
      backgroundColor: theme.colors.home.surface,
    },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    name: {
      flexShrink: 1,
      minWidth: 0,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    balance: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 22,
      letterSpacing: -0.3,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    addTile: { alignItems: 'center', gap: 4 },
    addText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    wrap: { marginHorizontal: 16, marginTop: 14 },
    fresh: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      padding: 14,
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
