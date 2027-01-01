import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import type { McIconName } from '@/components/iconName';
import { badgeInk, IconBadge, type BadgeTone } from '@/components/IconBadge';
import { ROW_GLYPH } from '@/components/rowMetrics';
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
  tone: BadgeTone;
  onPress: () => void;
}

/** The places Settings leads to, one to a line on one tile. */
export const ManageTiles = memo(function ManageTiles({ tiles }: { tiles: ManageTile[] }) {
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
          <IconBadge tone={tile.tone}>
            <MaterialCommunityIcons name={tile.icon} size={ROW_GLYPH} color={badgeInk(tile.tone)} />
          </IconBadge>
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
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    alert: { color: theme.colors.expenseText },
  })
);
