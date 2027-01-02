import { memo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { haptics } from '@/lib/haptics';
import { theme } from '@/constants/theme';
import { IconBadge } from '@/components/IconBadge';
import { SCREEN, tile } from '@/components/screenStyles';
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
const ICON = 21;
/** The round badge an icon stands on. */
const BADGE = 44;
/** The tile's side padding: small, so four names fit beside each other. */
const SIDE = 8;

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
  // Allow for the badge, gap and padding before placing Categories beside it.
  const labelSpace = (width - 2 * (SCREEN.gutter + SIDE)) / columns - BADGE - 8 - 6;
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
                  <IconBadge size={BADGE} style={styles.square}>
                    {null}
                  </IconBadge>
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
                <IconBadge size={BADGE} style={styles.square}>
                  <MaterialCommunityIcons name={s.icon} size={ICON} color={theme.colors.link} />
                  {badge > 0 && (
                    <View style={styles.count}>
                      <Text style={styles.countText}>{badge}</Text>
                    </View>
                  )}
                </IconBadge>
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
    // Eight line icons on rounded squares, all on one tile.
    square: { borderRadius: Math.round(BADGE * 0.34) },
    card: {
      ...tile(),
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: SIDE,
      paddingVertical: 18,
      rowGap: 18,
    },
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
    labelLine: { height: 16, justifyContent: 'center' },
    count: {
      position: 'absolute',
      top: -5,
      right: -6,
      minWidth: 18,
      minHeight: 18,
      paddingHorizontal: 4,
      borderWidth: 2,
      borderColor: theme.colors.surface,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
    countText: { fontFamily: theme.font.bodyBold, fontSize: 10, lineHeight: 12, color: theme.colors.onCoral },
    label: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
