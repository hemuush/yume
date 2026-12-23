import { memo } from 'react';
import { View, Pressable, StyleSheet, Animated as CoreAnimated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { usePrivacy } from '@/theme/PrivacyContext';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { accountTypeLabel, accountIcon, accountHue } from '@/lib/account';
import { withPressed } from '@/lib/pressed';
import { getScheme } from '@/theme/scheme';
import { useContentWidth } from '@/components/ColumnFrame';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { usePressScale } from '@/hooks/usePressScale';
import { HomeHead } from './HomeHead';
import { openingPart, useOpening } from './homeOpening';
import { homeTones, hueWash } from './homeTones';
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
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    offset.value = event.contentOffset.x;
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
        )} everyday`
      : undefined;
  return (
    <View style={styles.section}>
      <HomeHead title="Your accounts" detail={inHandLine} onSeeAll={onOpenAccounts} actionLabel="See all" />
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
          <AccountTile
            key={a.id}
            account={a}
            width={width}
            accent={accent}
            onOpen={onOpenAccount}
            order={i}
            offset={offset}
          />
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
          <View style={styles.addIconCircle}>
            <Feather name="plus" size={15} color={theme.colors.textPrimary} />
          </View>
          <Text style={styles.addText}>Add account</Text>
        </Pressable>
      </Animated.ScrollView>
    </View>
  );
}

/** How much smaller a tile gets as it leaves the edge of the screen. */
const EDGE_SHRINK = 0.045;

/** One account in its own colour, memoised so scrolling the row re-renders none of them. */
const AccountTile = memo(function AccountTile({
  account: a,
  width,
  accent,
  onOpen,
  order,
  offset,
}: {
  account: Account;
  width: number;
  accent: string;
  onOpen: (account: Account) => void;
  /** Its place in the row, and how far the row has been swiped: together, where the tile is on screen. */
  order: number;
  offset: SharedValue<number>;
}) {
  const icon = accountIcon(a.type, a.investment);
  const wash = hueWash(accountHue(a.type, accent));
  const { hideAmounts } = usePrivacy();
  const typeLabel = accountTypeLabel(a);
  const sensitive = a.type === 'savings';
  const masked = hideAmounts && sensitive;
  const isOwed = a.currentBalanceMinor < 0 && !masked;
  const balanceLabel = masked ? 'Balance hidden' : formatMoney(a.currentBalanceMinor, a.currency);
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.95);
  const reduce = useReduceMotion();
  const half = useContentWidth() / 2;
  const clock = useOpening();
  // The tile's middle from the middle of the screen, -1 at its left edge and 1 at its right.
  const place = useAnimatedStyle(() => {
    const mid = (SCREEN.gutter + order * (width + TILE_GAP) - offset.value + width / 2 - half) / half;
    const t = openingPart(clock.value, 420 + order * 90, 480);
    const edge = reduce ? 0 : Math.min(1, Math.max(0, Math.abs(mid) - 0.8));
    return {
      opacity: t,
      transform: [{ translateX: (1 - t) * 46 }, { scale: 1 - EDGE_SHRINK * edge }],
    };
  });
  const drift = useAnimatedStyle(() => {
    const mid = (SCREEN.gutter + order * (width + TILE_GAP) - offset.value + width / 2 - half) / half;
    return { transform: [{ translateX: reduce ? 0 : -mid * 22 }] };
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
        <View style={styles.face} pointerEvents="none">
          <LinearGradient
            colors={wash.slope}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Animated.View style={[styles.moon, drift]} />
        </View>
        <View style={styles.identity}>
          <View style={styles.iconChip}>
            <CategoryGlyph name={icon} size={16} color={wash.glyph} />
          </View>
          <Text style={styles.type} numberOfLines={a.investment ? 2 : 1}>
            {typeLabel}
          </Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {a.name}
        </Text>
        <Amount
          minor={a.currentBalanceMinor}
          currency={a.currency}
          sensitive={sensitive}
          style={[styles.balance, isOwed && styles.balanceOwed]}
          numberOfLines={1}
          adjustsFontSizeToFit
        />
      </AnimatedPressable>
    </Animated.View>
  );
});

const onPale = (light: string, dark: string) => (getScheme() === 'dark' ? dark : light);

const styles = themedValue(() =>
  StyleSheet.create({
    // A horizontally-scrolling strip of modern cards with gentle gaps between them.
    section: { gap: 4 },
    strip: { overflow: 'visible' },
    row: { paddingHorizontal: 16, columnGap: TILE_GAP },
    tile: { padding: 10, justifyContent: 'center', borderRadius: 14 },
    face: { ...StyleSheet.absoluteFill, borderRadius: 14, overflow: 'hidden' },
    // One soft circle in the corner, which drifts a little against the swipe.
    moon: {
      position: 'absolute',
      right: -30,
      top: -32,
      width: 84,
      height: 84,
      borderRadius: 42,
      backgroundColor: onPale('rgba(255,255,255,0.32)', 'rgba(255,255,255,0.05)'),
    },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
    iconChip: {
      width: 28,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: onPale('rgba(255,255,255,0.8)', 'rgba(255,255,255,0.12)'),
    },
    name: {
      minWidth: 0,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 16,
      color: theme.colors.textPrimary,
    },
    type: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 14,
      textTransform: 'capitalize',
      // Deeper than the usual secondary ink on light: it stands on a colour, not on white.
      color: onPale('#35435A', theme.colors.textSecondary),
    },
    balance: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 20,
      letterSpacing: -0.2,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    balanceOwed: { color: homeTones.owed },
    addTile: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.colors.home.control,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.colors.home.edge,
    },
    addIconCircle: {
      width: 28,
      height: 28,
      borderRadius: 10,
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
