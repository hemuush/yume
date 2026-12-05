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
const PER_ROW = 4;

export function QuickIcons({ badges = {} }: { badges?: Partial<Record<string, number>> }) {
  return (
    <View style={styles.card} accessibilityRole="toolbar">
      {[SHORTCUTS.slice(0, PER_ROW), SHORTCUTS.slice(PER_ROW)].map((line, i) => (
        <View key={i} style={styles.row}>
          {line.map((s) => {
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
                <Text style={styles.label} numberOfLines={1}>
                  {s.label}
                </Text>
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
      gap: 8,
      borderRadius: 20,
      backgroundColor: theme.colors.home.surface,
    },
    row: { flexDirection: 'row' },
    item: { flex: 1, minHeight: 44, alignItems: 'center', gap: 6 },
    tile: {
      width: 40,
      height: 40,
      borderRadius: 14,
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
    label: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textPrimary },
  })
);
