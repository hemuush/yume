import { memo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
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
  tone: keyof typeof TONES;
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
/** The card's padding at its sides. */
const CARD_SIDE = 4;

const TONES = {
  sky: { fill: 'primaryTint', glyph: 'link' },
  mint: { fill: 'secondaryTint', glyph: 'incomeText' },
  honey: { fill: 'goldTint', glyph: 'dueInk' },
  iris: { fill: 'accentTint', glyph: 'accentInk' },
} as const;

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
  const labelSpace = (width - 2 * (SCREEN.gutter + CARD_SIDE)) / columns - 42 - 8 - 6;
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
            const tone = TONES[s.tone];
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
                accessibilityLabel={
                  badge > 0 ? `${s.label}, ${badge} ${badge === 1 ? 'needs' : 'need'} a look` : s.label
                }
                onPress={() => {
                  haptics.tap();
                  pushOnce(s.route);
                }}
                style={itemStyle}
              >
                <View style={[styles.tile, { backgroundColor: theme.colors[tone.fill] }]}>
                  <MaterialCommunityIcons name={s.icon} size={23} color={theme.colors[tone.glyph]} />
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
    // Eight tinted tiles on one card, like the blocks above them.
    card: {
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: CARD_SIDE,
      paddingTop: 10,
      paddingBottom: 6,
      gap: 2,
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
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
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
