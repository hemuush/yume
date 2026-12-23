import { memo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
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
import { hueWash } from './homeTones';

type Shortcut = {
  key: string;
  tone: keyof typeof HUES;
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
  { key: 'bills', label: 'Scheduled', icon: 'calendar-clock-outline', tone: 'sky', route: '/recurring' },
  { key: 'budgets', label: 'Budgets', icon: 'wallet-outline', tone: 'mint', route: '/budgets' },
  { key: 'goals', label: 'Goals', icon: 'bullseye-arrow', tone: 'iris', route: '/savings-goals' },
  { key: 'loans', label: 'Loans', icon: 'hand-coin-outline', tone: 'honey', route: '/loans' },
  { key: 'invest', label: 'Invest', icon: 'chart-line', tone: 'mint', route: '/investments' },
  { key: 'friends', label: 'Friends', icon: 'account-group-outline', tone: 'iris', route: '/people' },
  { key: 'reports', label: 'Reports', icon: 'chart-box-outline', tone: 'sky', route: '/reports' },
  { key: 'categories', label: 'Categories', icon: 'shape-outline', tone: 'honey', route: '/categories' },
];
/** One hue for each kind of screen, washed out for its tile (see hueWash). */
const HUES = { sky: '#9EC5FC', mint: '#8FE8C8', honey: '#E0AC3F', iris: '#C9B8FF' } as const;
const TILE = 44;
const WIGGLE_MS = 560;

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

/** One shortcut: its tile gives a small wiggle as it is tapped. */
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
  const wash = hueWash(HUES[s.tone], true);
  const shake = useSharedValue(1);
  const wiggle = useAnimatedStyle(() => {
    const k = shake.value;
    const left = 1 - k;
    return {
      transform: [
        { rotate: `${Math.sin(k * Math.PI * 4) * 0.14 * left}rad` },
        { scale: 1 + 0.16 * Math.sin(k * Math.PI * 3) * left },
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
          shake.set(withTiming(1, { duration: WIGGLE_MS, easing: Easing.linear }));
        }
        pushOnce(s.route);
      }}
      style={style}
    >
      <Animated.View style={[styles.tile, wiggle]}>
        <LinearGradient
          colors={wash.slope}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.tileFace}
        />
        <MaterialCommunityIcons name={s.icon} size={22} color={wash.glyph} />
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
    // Eight tiles in their own hues straight on the page, no card behind them.
    card: { marginHorizontal: SCREEN.gutter, gap: 8 },
    row: { flexDirection: 'row' },
    item: { flex: 1, minWidth: 0, minHeight: 66, paddingHorizontal: 3, alignItems: 'center', gap: 6 },
    inline: { flexDirection: 'row', minHeight: 48, gap: 8 },
    inlineLabel: { flexShrink: 1, textAlign: 'left' },
    tile: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center' },
    tileFace: { ...StyleSheet.absoluteFill, borderRadius: 14 },
    badge: {
      position: 'absolute',
      top: -5,
      right: -5,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
    badgeText: { fontFamily: theme.font.bodyBold, fontSize: 11, lineHeight: 13, color: theme.colors.onCoral },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 16,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
