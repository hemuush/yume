import { memo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { haptics } from '@/lib/haptics';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { themedValue } from '@/theme/themedStyles';
import { ScaleButton } from '@/components/ScaleButton';
import { useStacked } from '@/hooks/useStacked';
import { Skeleton } from '@/components/Skeleton';
import { useReduceMotion } from '@/hooks/useReduceMotion';

type Shortcut = {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  route:
    | '/recurring'
    | '/budgets'
    | '/savings-goals'
    | '/loans'
    | '/investments'
    | '/people'
    | '/reports'
    | '/categories';
};

/** The screens people can reach directly from Home. */
export const SHORTCUTS: Shortcut[] = [
  { key: 'bills', label: 'Scheduled', icon: 'calendar-clock-outline', route: '/recurring' },
  { key: 'budgets', label: 'Budgets', icon: 'wallet-outline', route: '/budgets' },
  { key: 'goals', label: 'Goals', icon: 'bullseye-arrow', route: '/savings-goals' },
  { key: 'loans', label: 'Loans', icon: 'hand-coin-outline', route: '/loans' },
  { key: 'invest', label: 'Invest', icon: 'chart-line', route: '/investments' },
  { key: 'friends', label: 'Friends', icon: 'account-group-outline', route: '/people' },
  { key: 'reports', label: 'Reports', icon: 'chart-box-outline', route: '/reports' },
  { key: 'categories', label: 'Categories', icon: 'shape-outline', route: '/categories' },
];
const TILE = 42;
const HOP_MS = 620;

export const QuickIcons = memo(function QuickIcons({
  billsDue = 0,
  loading = false,
}: {
  billsDue?: number;
  loading?: boolean;
}) {
  const compact = useStacked();
  const columns = compact ? 2 : 4;
  const { width, fontScale } = useWindowDimensions();
  // Allow for the icon's tile, gap and padding before placing Categories beside it.
  const labelSpace = (width - 2 * SCREEN.gutter) / columns - TILE - 8 - 6;
  const inline = compact && labelSpace >= 76 * Math.max(1, fontScale);
  const itemStyle = inline ? [styles.item, styles.inline] : styles.item;
  return (
    <View
      style={styles.card}
      accessibilityRole="toolbar"
      accessibilityLabel="Home shortcuts"
      accessibilityElementsHidden={loading}
      importantForAccessibility={loading ? 'no-hide-descendants' : 'auto'}
    >
      {Array.from({ length: SHORTCUTS.length / columns }, (_, row) => (
        <View key={row} style={styles.row}>
          {SHORTCUTS.slice(row * columns, (row + 1) * columns).map((s) => {
            if (loading)
              return (
                <View key={s.key} style={itemStyle}>
                  <Skeleton width={TILE} height={TILE} radius={14} />
                  <Skeleton width={45} height={14} />
                </View>
              );
            return (
              <ShortcutTile
                key={s.key}
                shortcut={s}
                badge={s.key === 'bills' ? billsDue : 0}
                inline={inline}
                style={itemStyle}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
});

/** One shortcut: its tile hops and turns a little to each side as it is tapped. */
function ShortcutTile({
  shortcut: s,
  badge,
  inline,
  style,
}: {
  shortcut: Shortcut;
  badge: number;
  inline: boolean;
  style: React.ComponentProps<typeof ScaleButton>['style'];
}) {
  const reduce = useReduceMotion();
  const shake = useSharedValue(1);
  const wiggle = useAnimatedStyle(() => {
    const k = shake.value;
    const left = 1 - k;
    return {
      transform: [
        { perspective: 200 },
        { translateY: -5 * Math.sin(k * Math.PI) * left },
        { rotateY: `${Math.sin(k * Math.PI * 3) * 28 * left}deg` },
      ],
    };
  });
  return (
    <ScaleButton
      accessibilityRole="button"
      accessibilityLabel={badge > 0 ? `${s.label}, ${badge} need a look` : s.label}
      onPress={() => {
        haptics.tap();
        if (!reduce) {
          shake.set(0);
          shake.set(withTiming(1, { duration: HOP_MS, easing: Easing.linear }));
        }
        pushOnce(s.route);
      }}
      style={style}
    >
      <Animated.View style={[styles.tile, wiggle]}>
        <MaterialCommunityIcons name={s.icon} size={23} color={theme.colors.link} />
        {badge > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        )}
      </Animated.View>
      <Text style={[styles.label, inline && styles.inlineLabel]}>{s.label}</Text>
    </ScaleButton>
  );
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    // Eight white tiles straight on the page, no card behind them.
    card: { marginHorizontal: SCREEN.gutter, gap: 12 },
    row: { flexDirection: 'row' },
    item: { flex: 1, minWidth: 0, minHeight: 62, paddingHorizontal: 3, alignItems: 'center', gap: 5 },
    inline: { flexDirection: 'row', minHeight: 48, gap: 8 },
    inlineLabel: { flexShrink: 1, textAlign: 'left' },
    tile: {
      width: TILE,
      height: TILE,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.surface,
    },
    badge: {
      position: 'absolute',
      top: -4,
      right: -4,
      minWidth: 17,
      height: 17,
      paddingHorizontal: 4,
      borderRadius: 8.5,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
    badgeText: { fontFamily: theme.font.bodyBold, fontSize: 10, lineHeight: 12, color: theme.colors.onCoral },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 16,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
