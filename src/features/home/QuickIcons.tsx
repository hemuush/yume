import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { haptics } from '@/lib/haptics';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { withPressed } from '@/lib/pressed';
import { homeInk } from './homeInk';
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

/** The screens people reach from Home, one tap each, in two rows under the three entry buttons. */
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
export function QuickIcons({
  badges = {},
  loading = false,
}: {
  badges?: Partial<Record<string, number>>;
  loading?: boolean;
}) {
  const columns = useStacked() ? 2 : 4;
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
                <View key={s.key} style={styles.item}>
                  <Skeleton width={38} height={38} radius={13} />
                  <Skeleton width={45} height={14} />
                </View>
              );
            const badge = badges[s.key] ?? 0;
            return (
              <Pressable
                key={s.key}
                accessibilityRole="button"
                accessibilityLabel={badge > 0 ? `${s.label}, ${badge} need a look` : s.label}
                onPress={() => {
                  haptics.tap();
                  pushOnce(s.route);
                }}
                style={withPressed(styles.item)}
              >
                <View style={styles.tile}>
                  <Feather name={s.icon} size={19} color={homeInk.link} />
                  {badge > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{badge}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.label}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
      paddingVertical: 8,
      paddingHorizontal: 4,
      gap: 4,
      borderRadius: 20,
      backgroundColor: theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
      borderWidth: StyleSheet.hairlineWidth,
    },
    row: { flexDirection: 'row' },
    item: {
      flex: 1,
      minWidth: 0,
      minHeight: 56,
      paddingVertical: 2,
      paddingHorizontal: 3,
      alignItems: 'center',
      gap: 4,
    },
    tile: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: homeInk.chip,
    },
    badge: {
      position: 'absolute',
      top: -3,
      right: -3,
      minWidth: 16,
      height: 16,
      paddingHorizontal: 4,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
    badgeText: { fontFamily: theme.font.bodyBold, fontSize: 10, lineHeight: 12, color: theme.colors.onCoral },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      textAlign: 'center',
      color: theme.colors.textPrimary,
    },
  })
);
