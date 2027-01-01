import { View, StyleSheet } from 'react-native';
import { ROW_ICON } from '@/components/rowMetrics';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { shortMonth } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';

/** A row gives the tile a badge's width, so its text stops growing where a four-letter month still fits on one line. */
const TILE_FONT_SCALE = 1.3;

/** A date as two short lines ("5" over "Sept"), where a row about a day has its badge. */
export function DateTile({ iso }: { iso: string }) {
  return (
    <View style={styles.tile}>
      <Text maxFontSizeMultiplier={TILE_FONT_SCALE} style={styles.day}>
        {Number(iso.slice(8, 10))}
      </Text>
      <Text maxFontSizeMultiplier={TILE_FONT_SCALE} style={styles.month} numberOfLines={1}>
        {shortMonth(iso)}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: { minWidth: ROW_ICON, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
    day: {
      fontFamily: theme.font.bodyMedium,
      fontVariant: ['tabular-nums'],
      fontSize: 15,
      lineHeight: 19,
      color: theme.colors.textPrimary,
    },
    month: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      color: theme.colors.textSecondary,
    },
  })
);
