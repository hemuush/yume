import { StyleSheet, View } from 'react-native';
import { GrowFill } from '@/components/GrowFill';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN, screenStyles, tile } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

const BAR = 8;
/** The pill is 36 tall: the rest of a full touch target lies around it. */
const SLOP = { top: 6, bottom: 6, left: 4, right: 4 };

/**
 * Today under the plants, on the same tile as Home's: what is left of the daily goal, a bar that fills as the day's
 * spending nears it, and the way to change the goal. While the day's figures are not known (or sensitive amounts are
 * hidden: `showBar` off) the bar is left out.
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
        <View style={[styles.words, stacked && styles.wordsStacked]}>
          {spentMinor != null ? (
            <>
              <Text style={[styles.title, over && styles.over]}>
                {over
                  ? `${formatMoney(spent - goalMinor)} over today’s goal`
                  : `${formatMoney(goalMinor - spent)} left today`}
              </Text>
              <Text style={styles.sub}>
                Spent {formatMoneyDisplay(spent)} · goal {formatMoney(goalMinor)} a day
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
          style={[screenStyles.pill, stacked && styles.pillStacked]}
          onPress={onEditGoal}
        >
          <Text style={screenStyles.pillText}>Edit goal</Text>
        </ScaleButton>
      </View>
      {showBar && (
        <View
          style={styles.track}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Spent ${Math.round(share * 100)}% of today’s goal`}
        >
          {/* It stops at full; the words say how far past the goal the day is. */}
          <GrowFill
            animKey="garden:today"
            pct={Math.min(1, share) * 100}
            style={[styles.fill, over && styles.fillOver]}
          />
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    tile: { ...tile(), marginHorizontal: SCREEN.gutter, marginTop: 16, paddingVertical: 14 },
    row: { flexDirection: 'row', alignItems: 'center', columnGap: 12 },
    stacked: { flexDirection: 'column', alignItems: 'stretch', rowGap: 10 },
    words: { flex: 1, minWidth: 0 },
    wordsStacked: { flex: 0 },
    pillStacked: { alignSelf: 'flex-start' },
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
    track: {
      height: BAR,
      marginTop: 12,
      borderRadius: BAR / 2,
      overflow: 'hidden',
      backgroundColor: theme.colors.track,
    },
    fill: { height: BAR, borderRadius: BAR / 2, backgroundColor: theme.colors.data },
    fillOver: { backgroundColor: theme.colors.expenseText },
  })
);
