import { StyleSheet, View } from 'react-native';
import { ArcGauge } from '@/features/home/ArcGauge';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN, screenStyles, tile } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

/** The pill is 36 tall: the rest of a full touch target lies around it. */
const SLOP = { top: 6, bottom: 6, left: 4, right: 4 };

/**
 * Today under the plants, on the same tile as Home's: what is left of the daily goal, Home's half ring filling as the
 * day's spending nears it, and the way to change the goal. While the day's figures are not known (or sensitive amounts
 * are hidden: `showBar` off) the ring is left out.
 */
export function GardenToday({
  goalMinor,
  spentMinor,
  showBar,
  onEditGoal,
}: {
  goalMinor: number;
  /** What went out today; null until it is read. */
  spentMinor: number | null;
  showBar: boolean;
  onEditGoal: () => void;
}) {
  const stacked = useStacked();
  const spent = spentMinor ?? 0;
  const over = spent > goalMinor;
  const share = goalMinor > 0 ? Math.max(0, spent / goalMinor) : 0;
  return (
    <View style={styles.tile}>
      <View style={[styles.row, stacked && styles.stacked]}>
        {showBar && (
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Spent ${Math.round(share * 100)}% of today’s goal`}
          >
            {/* It stops at full; the words say how far past the goal the day is. */}
            <ArcGauge pct={share * 100} color={over ? theme.colors.expenseText : theme.colors.data} />
          </View>
        )}
        <View style={[styles.words, stacked && styles.wordsStacked]}>
          {spentMinor != null ? (
            <>
              <Text style={[styles.title, over && styles.over]}>
                {over
                  ? `${formatMoney(spent - goalMinor)} over today’s goal`
                  : `${formatMoney(goalMinor - spent)} left today`}
              </Text>
              <Text style={styles.sub}>
                {formatMoneyDisplay(spent)} spent of {formatMoney(goalMinor)} goal
              </Text>
            </>
          ) : (
            <Text style={styles.sub}>Daily goal · under {formatMoney(goalMinor)}</Text>
          )}
        </View>
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel="Change daily goal"
          hitSlop={SLOP}
          style={[screenStyles.pill, styles.pill, stacked && styles.pillStacked]}
          onPress={onEditGoal}
        >
          <Text style={screenStyles.pillText}>Edit goal</Text>
        </ScaleButton>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: { ...tile(), marginHorizontal: SCREEN.gutter, marginTop: 16, paddingVertical: 14 },
    // Short of room, the pill takes the next line, as the garden's does on Home.
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 8 },
    stacked: { flexDirection: 'column', alignItems: 'flex-start' },
    words: { flexGrow: 1, flexShrink: 1, flexBasis: 128, minWidth: 128 },
    wordsStacked: { flexGrow: 0, flexBasis: 'auto', minWidth: 0, alignSelf: 'stretch' },
    pill: { marginLeft: 'auto' },
    pillStacked: { marginLeft: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    over: { color: theme.colors.expenseText },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
  })
);
