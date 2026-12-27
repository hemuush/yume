import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import type { McIconName } from '@/components/iconName';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { ScaleButton } from '@/components/ScaleButton';
import { themedStyles } from '@/theme/themedStyles';

export interface ManageTile {
  label: string;
  sub: string;
  /** Something here needs a look. */
  alert?: boolean;
  icon: McIconName;
  tone: 'lavender' | 'mint' | 'coral' | 'gold';
  onPress: () => void;
}

/** The places Settings leads to, two across (one across with large text). */
export const ManageTiles = memo(function ManageTiles({ tiles }: { tiles: ManageTile[] }) {
  const stacked = useStacked('early');
  const tones = {
    lavender: [theme.colors.accentTint, theme.colors.accentInk],
    mint: [theme.colors.secondaryTint, theme.colors.incomeText],
    coral: [theme.colors.expenseTint, theme.colors.expenseText],
    gold: [theme.colors.goldTint, theme.colors.warnInk],
  } as const;
  return (
    <View style={styles.grid}>
      {tiles.map((tile) => (
        <ScaleButton
          key={tile.label}
          onPress={tile.onPress}
          accessibilityRole="button"
          accessibilityLabel={tile.label}
          accessibilityHint={tile.sub}
          style={[styles.tile, stacked && styles.tileWide]}
        >
          <View style={[styles.icon, { backgroundColor: tones[tile.tone][0] }]}>
            <MaterialCommunityIcons name={tile.icon} size={16} color={tones[tile.tone][1]} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.label}>{tile.label}</Text>
            <Text style={[styles.sub, tile.alert && styles.alert]}>{tile.sub}</Text>
          </View>
        </ScaleButton>
      ))}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: SCREEN.gutter },
    tile: {
      flexGrow: 1,
      flexBasis: '45%',
      minWidth: 0,
      minHeight: 50,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: theme.radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      ...theme.shadow.card,
    },
    tileWide: { flexBasis: '100%' },
    icon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    copy: { flex: 1, minWidth: 0 },
    label: { fontFamily: theme.font.bodyBold, fontSize: 13, lineHeight: 17, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 16, color: theme.colors.textSecondary },
    alert: { color: theme.colors.expenseText },
  })
);
