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
  route: '/recurring' | '/budgets' | '/savings-goals' | '/loans' | '/split';
};

/** The screens people reach most from Home, one tap each, under the three entry buttons. */
export const SHORTCUTS: Shortcut[] = [
  { key: 'bills', label: 'Bills', icon: 'calendar', route: '/recurring' },
  { key: 'budgets', label: 'Budgets', icon: 'pie-chart', route: '/budgets' },
  { key: 'goals', label: 'Goals', icon: 'target', route: '/savings-goals' },
  { key: 'loans', label: 'Loans', icon: 'home', route: '/loans' },
  { key: 'split', label: 'Split', icon: 'users', route: '/split' },
];

export function QuickIcons({ badges = {} }: { badges?: Partial<Record<string, number>> }) {
  return (
    <View style={styles.row} accessibilityRole="toolbar">
      {SHORTCUTS.map((s) => {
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
              <Feather name={s.icon} size={22} color={homeInk.link} />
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
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { marginHorizontal: SCREEN.gutter - 4, marginTop: 14, flexDirection: 'row' },
    item: { flex: 1, minHeight: 44, alignItems: 'center', gap: 6 },
    tile: {
      width: 50,
      height: 50,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.surface,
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
