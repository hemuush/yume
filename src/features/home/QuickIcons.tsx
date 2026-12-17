import { memo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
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
  icon: React.ComponentProps<typeof Feather>['name'];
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
  { key: 'bills', label: 'Scheduled', icon: 'calendar', route: '/recurring' },
  { key: 'budgets', label: 'Budgets', icon: 'pie-chart', route: '/budgets' },
  { key: 'goals', label: 'Goals', icon: 'target', route: '/savings-goals' },
  { key: 'loans', label: 'Loans', icon: 'home', route: '/loans' },
  { key: 'invest', label: 'Invest', icon: 'trending-up', route: '/investments' },
  { key: 'friends', label: 'Friends', icon: 'users', route: '/people' },
  { key: 'reports', label: 'Reports', icon: 'bar-chart-2', route: '/reports' },
  { key: 'categories', label: 'Categories', icon: 'tag', route: '/categories' },
];
/** Each shortcut's tile takes one of four soft tints in turn, with a deep glyph of the same hue. */
const TONES = [
  { fill: 'primaryTint', glyph: 'link' },
  { fill: 'secondaryTint', glyph: 'incomeText' },
  { fill: 'goldTint', glyph: 'dueInk' },
  { fill: 'accentTint', glyph: 'link' },
] as const;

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
  // Allow for the 42 dp icon, gap and padding before placing Categories beside it.
  const labelSpace = (width - 2 * SCREEN.gutter) / columns - 42 - 8 - 6;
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
          {SHORTCUTS.slice(row * columns, (row + 1) * columns).map((s, col) => {
            const tone = TONES[(row * columns + col) % TONES.length];
            if (loading)
              return (
                <View key={s.key} style={itemStyle}>
                  <Skeleton width={42} height={42} radius={14} />
                  <Skeleton width={45} height={14} />
                </View>
              );
            const badge = s.key === 'bills' ? billsDue : 0;
            return (
              <ScaleButton
                key={s.key}
                accessibilityRole="button"
                accessibilityLabel={badge > 0 ? `${s.label}, ${badge} need a look` : s.label}
                onPress={() => {
                  haptics.tap();
                  pushOnce(s.route);
                }}
                style={itemStyle}
              >
                <View style={[styles.tile, { backgroundColor: theme.colors[tone.fill] }]}>
                  <Feather name={s.icon} size={19} color={theme.colors[tone.glyph]} />
                  {badge > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{badge}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.label, inline && styles.inlineLabel]}>{s.label}</Text>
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
    // Eight tinted tiles straight on the page, no card behind them.
    card: { marginHorizontal: SCREEN.gutter, gap: 2 },
    row: { flexDirection: 'row' },
    item: {
      flex: 1,
      minWidth: 0,
      minHeight: 66,
      paddingVertical: 2,
      paddingHorizontal: 3,
      alignItems: 'center',
      gap: 6,
    },
    inline: { flexDirection: 'row', minHeight: 54, gap: 8 },
    inlineLabel: { flexShrink: 1, textAlign: 'left' },
    tile: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badge: {
      position: 'absolute',
      top: -4,
      right: -4,
      minWidth: 17,
      height: 17,
      paddingHorizontal: 4,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
    badgeText: { fontFamily: theme.font.bodyBold, fontSize: 10, lineHeight: 12, color: theme.colors.onCoral },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
