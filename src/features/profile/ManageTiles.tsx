import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import type { McIconName } from '@/components/iconName';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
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

/** The places Settings leads to, one to a line with fine rules between. */
export const ManageTiles = memo(function ManageTiles({ tiles }: { tiles: ManageTile[] }) {
  const tones = {
    lavender: theme.colors.accentInk,
    mint: theme.colors.incomeText,
    coral: theme.colors.expenseText,
    gold: theme.colors.warnInk,
  } as const;
  return (
    <View style={h.card}>
      {tiles.map((tile, i) => (
        <ScaleButton
          key={tile.label}
          onPress={tile.onPress}
          accessibilityRole="button"
          accessibilityLabel={tile.label}
          accessibilityHint={tile.sub}
          style={h.row}
        >
          {i > 0 && <View style={h.rowRule} />}
          <View style={styles.icon}>
            <MaterialCommunityIcons name={tile.icon} size={17} color={tones[tile.tone]} />
          </View>
          <View style={h.mid}>
            <Text style={h.title}>{tile.label}</Text>
            <Text style={[styles.sub, tile.alert && styles.alert]}>{tile.sub}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={theme.colors.textMuted} />
        </ScaleButton>
      ))}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    icon: { width: 30, alignItems: 'center' },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    alert: { color: theme.colors.expenseText },
  })
);
