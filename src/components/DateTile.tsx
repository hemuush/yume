import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { shortMonth } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';

/** The rows that hold a tile give it 40 dp, so its text stops growing where three letters still fit on one line. */
const TILE_FONT_SCALE = 1.3;

/**
 * A date as a small tile ("01" over "OCT") for rows about a day (Home's Upcoming, Plan's Coming up, recurring
 * dates). `urgent` = red for overdue/due today; `soon` = amber for the next few days.
 */
export function DateTile({
  iso,
  background = theme.colors.surfaceAlt,
  urgent = false,
  soon = false,
}: {
  iso: string;
  background?: string;
  urgent?: boolean;
  soon?: boolean;
}) {
  const warn = !urgent && soon;
  const fill = urgent ? theme.colors.expenseTint : warn ? theme.colors.idGold : background;
  return (
    <View style={[styles.tile, { backgroundColor: fill }]}>
      <Text
        maxFontSizeMultiplier={TILE_FONT_SCALE}
        style={[styles.day, urgent && styles.urgent, warn && styles.soon]}
      >
        {iso.slice(8, 10)}
      </Text>
      <Text
        maxFontSizeMultiplier={TILE_FONT_SCALE}
        style={[styles.month, urgent && styles.urgent, warn && styles.soon]}
      >
        {shortMonth(iso).slice(0, 3).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      minWidth: SCREEN.mark,
      minHeight: SCREEN.mark,
      paddingHorizontal: 2,
      paddingVertical: 4,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    day: {
      fontFamily: theme.font.roundedBold,
      fontSize: 15,
      lineHeight: 17,
      color: theme.colors.textPrimary,
    },
    month: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      letterSpacing: 0.7,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    urgent: { color: theme.colors.expenseText },
    soon: { color: theme.colors.warnInk },
  })
);
