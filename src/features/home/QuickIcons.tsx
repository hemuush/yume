import { memo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { haptics } from '@/lib/haptics';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { ScaleButton } from '@/components/ScaleButton';
import { useStacked } from '@/hooks/useStacked';
import { Skeleton } from '@/components/Skeleton';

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
const ICON = 22;
/** The soft tile an icon stands on. */
const TILE = 48;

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
  // Allow for the tile, gap and padding before placing Categories beside it.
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
                  <View style={styles.tile} />
                  <View style={styles.labelLine}>
                    <Skeleton width={45} height={11} radius={4} />
                  </View>
                </View>
              );
            const badge = s.key === 'bills' ? billsDue : 0;
            return (
              <ScaleButton
                key={s.key}
                accessibilityRole="button"
                accessibilityLabel={
                  badge > 0 ? `${s.label}, ${badge} ${badge === 1 ? 'needs' : 'need'} a look` : s.label
                }
                onPress={() => {
                  haptics.tap();
                  pushOnce(s.route);
                }}
                style={itemStyle}
              >
                <View style={styles.tile}>
                  <MaterialCommunityIcons name={s.icon} size={ICON} color={theme.colors.link} />
                  {badge > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{badge}</Text>
                    </View>
                  )}
                </View>
                {/* A slightly larger phone font shrinks “Categories” a touch rather than breaking it mid-word. */}
                <Text
                  style={[styles.label, inline && styles.inlineLabel]}
                  numberOfLines={inline ? undefined : 1}
                  adjustsFontSizeToFit={!inline}
                  minimumFontScale={0.8}
                >
                  {s.label}
                </Text>
              </ScaleButton>
            );
          })}
        </View>
      ))}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    // Eight line icons, each on its own soft tile.
    card: { marginHorizontal: SCREEN.gutter, gap: 12 },
    row: { flexDirection: 'row' },
    item: {
      flex: 1,
      minWidth: 0,
      paddingHorizontal: 3,
      justifyContent: 'center',
      alignItems: 'center',
      gap: 7,
    },
    inline: { flexDirection: 'row', justifyContent: 'flex-start', gap: 8 },
    inlineLabel: { flexShrink: 1, textAlign: 'left' },
    labelLine: { height: 15, justifyContent: 'center' },
    tile: {
      width: TILE,
      height: TILE,
      borderRadius: theme.radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surface,
    },
    badge: {
      position: 'absolute',
      top: -5,
      right: -5,
      minWidth: 18,
      minHeight: 18,
      paddingHorizontal: 4,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
    badgeText: { fontFamily: theme.font.bodyBold, fontSize: 11, lineHeight: 13, color: theme.colors.onCoral },
    label: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 15,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
