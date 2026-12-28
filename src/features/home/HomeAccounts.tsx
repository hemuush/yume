import { memo } from 'react';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { Amount } from '@/components/Amount';
import { usePrivacy } from '@/theme/PrivacyContext';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { theme } from '@/constants/theme';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { accountTypeLabel, accountIcon, accountHue } from '@/lib/account';
import { categoryTone } from '@/lib/categoryTone';
import { withPressed, withPressedSurface } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import { SCREEN } from '@/components/screenStyles';
import { Section } from '@/components/Section';
import type { Account } from '@/types';
import { themedStyles } from '@/theme/themedStyles';
import { useAccountTileWidth, TILE_GAP, TILE_HEIGHT } from './useAccountTileWidth';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';

/** Accounts shown in the row; the rest are one tap away under "See all". */
const PREVIEW_ACCOUNTS = 8;
/** How much the leading tile grows while the row is moving. */
const TILE_GROWTH = 0.035;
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
  const reduceMotion = useReduceMotion();
  // The tile at the front stands a little larger only while the row moves; at rest all tiles are alike.
  const scrollX = useSharedValue(0);
  const moving = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollX.value = e.contentOffset.x;
    },
    onBeginDrag: () => {
      moving.value = withTiming(1, timing(DURATIONS.quick));
    },
    onEndDrag: () => {
      moving.value = withTiming(0, timing(DURATIONS.quick));
    },
    onMomentumBegin: () => {
      moving.value = withTiming(1, timing(DURATIONS.quick));
    },
    onMomentumEnd: () => {
      moving.value = withTiming(0, timing(DURATIONS.quick));
    },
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
  // An account with nothing in it (under 50 paise either way) still has its tile, after the ones that hold or owe
  // something, so a new account shows as soon as it is added. A masked account keeps its place whatever its balance.
  const isEmpty = (a: Account) =>
    !(hideAmounts && a.type === 'savings') && Math.abs(a.currentBalanceMinor) < 50;
  const savings = accounts.filter((a) => a.type === 'savings');
  const everyday = accounts.filter((a) => a.type !== 'savings');
  const ordered = [...everyday, ...savings];
  const preview = [...ordered.filter((a) => !isEmpty(a)), ...ordered.filter(isEmpty)].slice(
    0,
    PREVIEW_ACCOUNTS
  );
  // Money you can reach today: bank, cash and wallet balances in the default currency, an overdrawn one taken off.
  // Savings, investments and cards stay out, so the line never reveals a hidden savings figure.
  const inHand = accounts.filter(
    (a) => IN_HAND_TYPES.has(a.type) && !a.investment && a.currency === currency
  );
  const inHandLine =
    currency && inHand.some((a) => Math.abs(a.currentBalanceMinor) >= 50)
      ? `${formatMoneyDisplay(
          inHand.reduce((sum, a) => sum + a.currentBalanceMinor, 0),
          currency
        )} in everyday accounts`
      : undefined;
  return (
    <Section
      compact
      title="Your accounts"
      subtitle={inHandLine}
      onSeeAll={onOpenAccounts}
      actionLabel="See all"
    >
      <Animated.ScrollView
        onScroll={reduceMotion ? undefined : onScroll}
        scrollEventThrottle={16}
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
        {preview.map((a, i) => (
          <GrowingTile
            key={a.id}
            at={i * (width + TILE_GAP)}
            step={width + TILE_GAP}
            x={scrollX}
            moving={moving}
          >
            <AccountTile account={a} width={width} accent={accent} onOpen={onOpenAccount} />
          </GrowingTile>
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
    </Section>
  );
}

function GrowingTile({
  at,
  step,
  x,
  moving,
  children,
}: {
  /** The scroll offset at which this tile is at the front. */
  at: number;
  step: number;
  x: SharedValue<number>;
  moving: SharedValue<number>;
  children: React.ReactNode;
}) {
  const grow = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + TILE_GROWTH * moving.get() * Math.max(0, 1 - Math.abs(at - x.get()) / step) }],
  }));
  return <Animated.View style={grow}>{children}</Animated.View>;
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
  // "Credit card", as the account's own sheet writes it.
  const typeLabel = accountTypeLabel(a).replace(/^./, (first) => first.toUpperCase());
  const sensitive = a.type === 'savings';
  const masked = hideAmounts && sensitive;
  const isOwed = a.currentBalanceMinor <= -50 && !masked;
  const balanceLabel = masked ? 'Balance hidden' : formatMoney(a.currentBalanceMinor, a.currency);

  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onOpen(a);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${a.name}, ${typeLabel}, ${balanceLabel}. Open summary`}
      style={withPressedSurface(accent, theme.colors.home.surface, [
        styles.tile,
        { width, minHeight: TILE_HEIGHT, flexGrow: 1 },
      ])}
    >
      <View style={styles.identity}>
        <View style={[styles.iconChip, tone && { backgroundColor: tone.fill }]}>
          <CategoryGlyph name={icon} size={17} color={tone?.glyph ?? hue} />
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
    </Pressable>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    // A horizontally-scrolling strip of modern cards with gentle gaps between them.
    strip: { overflow: 'visible' },
    row: { paddingHorizontal: SCREEN.gutter, columnGap: TILE_GAP },
    tile: {
      padding: 12,
      justifyContent: 'center',
      gap: 2,
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
    iconChip: {
      width: 30,
      height: 30,
      borderRadius: 10,
      backgroundColor: theme.colors.home.control,
      alignItems: 'center',
      justifyContent: 'center',
    },
    name: {
      flexGrow: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 17,
      color: theme.colors.textPrimary,
    },
    type: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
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
    wrap: { marginHorizontal: SCREEN.gutter },
    fresh: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      padding: 16,
      gap: 6,
      ...theme.shadow.card,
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
