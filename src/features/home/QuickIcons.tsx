import { memo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { haptics } from '@/lib/haptics';
import { theme } from '@/constants/theme';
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
    | '/budgets'
    | '/reports'
    | '/investments'
    | '/loans'
    | '/savings-goals'
    | '/people'
    | '/categories'
    | '/family-sheet';
};

/** The screens Home's "More" tiles open. Scheduled has a section of its own. */
export const SHORTCUTS: Shortcut[] = [
  { key: 'budgets', label: 'Budgets', icon: 'wallet-outline', route: '/budgets' },
  { key: 'reports', label: 'Reports', icon: 'chart-box-outline', route: '/reports' },
  { key: 'invest', label: 'Invest', icon: 'chart-line', route: '/investments' },
  { key: 'loans', label: 'Loans', icon: 'hand-coin-outline', route: '/loans' },
  { key: 'goals', label: 'Goals', icon: 'bullseye-arrow', route: '/savings-goals' },
  { key: 'friends', label: 'Friends', icon: 'account-group-outline', route: '/people' },
  { key: 'categories', label: 'Categories', icon: 'shape-outline', route: '/categories' },
  { key: 'family', label: 'Family sheet', icon: 'file-document-outline', route: '/family-sheet' },
];
const ICON = 22;
/** Between two tiles, across and down. */
const GAP = 8;
/** A tile's side padding: small, so four names fit beside each other. */
const SIDE = 4;

export const QuickIcons = memo(function QuickIcons({ loading = false }: { loading?: boolean }) {
  const compact = useStacked();
  const columns = compact ? 2 : 4;
  const { width, fontScale } = useWindowDimensions();
  // Allow for the icon, gap and padding before placing Categories beside it.
  const labelSpace = (width - 2 * SCREEN.gutter - GAP * (columns - 1)) / columns - ICON - 8 - 2 * SIDE;
  const inline = compact && labelSpace >= 76 * Math.max(1, fontScale);
  const itemStyle = inline ? [styles.item, styles.inline] : styles.item;
  return (
    <View
      style={styles.grid}
      accessibilityRole="toolbar"
      accessibilityLabel="More screens"
      accessibilityElementsHidden={loading}
      importantForAccessibility={loading ? 'no-hide-descendants' : 'auto'}
    >
      {Array.from({ length: SHORTCUTS.length / columns }, (_, row) => (
        <View key={row} style={styles.row}>
          {SHORTCUTS.slice(row * columns, (row + 1) * columns).map((s) => {
            if (loading)
              return (
                <View key={s.key} style={itemStyle}>
                  <View style={styles.iconSpace} />
                  <View style={styles.labelLine}>
                    <Skeleton width={45} height={11} radius={4} />
                  </View>
                </View>
              );
            return (
              <ScaleButton
                key={s.key}
                accessibilityRole="button"
                accessibilityLabel={s.label}
                onPress={() => {
                  haptics.tap();
                  pushOnce(s.route);
                }}
                style={itemStyle}
              >
                <MaterialCommunityIcons name={s.icon} size={ICON} color={theme.colors.link} />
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
    // Eight line icons, a small tile each.
    grid: { marginHorizontal: SCREEN.gutter, rowGap: GAP },
    row: { flexDirection: 'row', columnGap: GAP },
    item: {
      ...tile(),
      borderRadius: theme.radius.lg,
      flex: 1,
      minWidth: 0,
      minHeight: 60,
      paddingHorizontal: SIDE,
      paddingVertical: 8,
      justifyContent: 'center',
      alignItems: 'center',
      gap: 4,
    },
    inline: { flexDirection: 'row', justifyContent: 'flex-start', gap: 8, paddingHorizontal: 12 },
    inlineLabel: { flexShrink: 1, textAlign: 'left' },
    iconSpace: { height: ICON },
    labelLine: { height: 16, justifyContent: 'center' },
    label: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
