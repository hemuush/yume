import { memo, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { GrowFill } from '@/components/GrowFill';
import { Skeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { todayPace } from './AllowanceTile';
import { homeInk } from '@/theme/ink';
import { useStacked } from '@/hooks/useStacked';

/** Share of the goal at which the line turns amber: close, but not over. */
const NEAR = 0.85;

/**
 * Today against the daily spending goal, and Suu's Garden, over one fine line that fills as the day's spending nears
 * the goal. The left half is one button (what is left, and the goal with a pencil) that opens the goal sheet; the right half is the garden's streak and opens the Garden. With no goal set it invites
 * one, saying too what today can still take when the month's figures are handed to it (`free`), and the streak shows
 * no number.
 */
export const TodayRow = memo(function TodayRow({
  goalMinor,
  spentMinor,
  streakDays,
  onEditGoal,
  onOpenGarden,
  free = null,
}: {
  goalMinor: number | null;
  /** What went out today. */
  spentMinor: number;
  /** The days in a row under the goal; null while unknown or with no goal. */
  streakDays: number | null;
  onEditGoal: () => void;
  onOpenGarden: () => void;
  /** Today's spending and its share of what is free, used only while no goal is set. */
  free?: { spentMinor: number; budgetMinor: number } | null;
}) {
  const stacked = useStacked();
  // Today's figures already leave out hidden categories, so they show, as Spent and Activity's do.
  const money = (minor: number) => formatMoney(minor);
  const hasGoal = goalMinor != null && goalMinor > 0;
  const share = hasGoal ? spentMinor / goalMinor : 0;
  const over = hasGoal && spentMinor > goalMinor;
  const pace = !hasGoal && free ? todayPace(free.spentMinor, free.budgetMinor) : null;
  const alarm = over || !!pace?.alarm;
  const lineColor = alarm ? homeInk.negative : share >= NEAR ? theme.colors.warnInk : theme.colors.data;
  const filled = Math.min(100, (pace ? pace.share : share) * 100);
  const title = hasGoal
    ? over
      ? `${money(spentMinor - goalMinor)} over today`
      : `${money(goalMinor - spentMinor)} left today`
    : pace
      ? pace.over
        ? `${money(-pace.remainingMinor)} over pace`
        : `${money(pace.remainingMinor)} left today`
      : 'Set a daily goal';
  const sub = hasGoal
    ? `of ${money(goalMinor)} daily goal`
    : pace
      ? `${money(pace.spentMinor)} spent · set a daily goal`
      : 'A plant for each day under it';
  const streak = streakDays ?? 0;
  // A double buzz when new spending takes today past the goal. Not on opening, and not for a changed goal.
  const before = useRef({ over, spentMinor, hasGoal });
  useEffect(() => {
    const was = before.current;
    before.current = { over, spentMinor, hasGoal };
    if (over && was.hasGoal && !was.over && spentMinor > was.spentMinor) haptics.warn();
  }, [over, spentMinor, hasGoal]);
  const counted = hasGoal && streakDays != null;
  const gardenLabel = counted ? `${streak} ${streak === 1 ? 'day' : 'days'}` : 'Garden';
  // A streak of nothing says nothing: the sprout alone still opens the garden.
  const bare = counted && streak === 0;
  return (
    <View style={styles.wrap}>
      <View style={[styles.row, stacked && styles.stacked]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            hasGoal
              ? `${title}, ${sub}. Edit daily goal`
              : pace
                ? `${title}, ${money(pace.spentMinor)} spent. Set a daily goal`
                : 'Set a daily goal'
          }
          onPress={onEditGoal}
          style={withPressed([styles.main, stacked && styles.mainStacked])}
        >
          <View style={styles.copy}>
            <Text style={[styles.title, alarm && styles.over]}>{title}</Text>
            <View style={styles.subRow}>
              <Text style={styles.sub}>{sub}</Text>
              {(hasGoal || pace) && <Feather name="edit-2" size={12} color={homeInk.secondary} />}
            </View>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            hasGoal && streakDays != null
              ? `Suu’s garden, ${streak} ${streak === 1 ? 'day' : 'days'} under your goal`
              : 'Suu’s garden'
          }
          onPress={onOpenGarden}
          style={withPressed([styles.garden, bare && styles.gardenBare, stacked && styles.gardenStacked])}
        >
          <MaterialCommunityIcons name="sprout" size={16} color={homeInk.positive} />
          {!bare && (
            <View>
              <Text style={styles.gardenText}>{gardenLabel}</Text>
              {/* On its own line, so the figures beside it keep their room on a narrow phone. */}
              {counted && <Text style={styles.gardenSub}>under goal</Text>}
            </View>
          )}
        </Pressable>
      </View>
      <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <GrowFill animKey="home:today" pct={filled} style={[styles.fill, { backgroundColor: lineColor }]} />
      </View>
    </View>
  );
});

/** The same line while Home loads, as tall as the real one so nothing under it moves. */
export function TodayRowSkeleton() {
  const stacked = useStacked();
  return (
    <View style={styles.wrap}>
      <View style={[styles.row, stacked && styles.stacked]}>
        <View style={[styles.main, stacked && styles.mainStacked]}>
          <Skeleton width={180} height={14} radius={4} />
        </View>
        <View style={[styles.garden, stacked && styles.gardenStacked]}>
          <Skeleton width={56} height={14} radius={4} />
        </View>
      </View>
      <View style={styles.track} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
    main: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center' },
    mainStacked: { flex: 0 },
    // One line where there is room; the goal goes under what is left where there is not.
    copy: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 7,
    },
    track: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: theme.colors.home.selected },
    fill: { height: 4, borderRadius: 2 },
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 18,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    over: { color: homeInk.negative },
    subRow: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', columnGap: 6 },
    sub: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      color: homeInk.secondary,
    },
    garden: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 },
    gardenBare: { minWidth: 44, justifyContent: 'flex-end' },
    gardenStacked: { alignSelf: 'flex-start' },
    gardenSub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 14, color: homeInk.secondary },
    gardenText: { fontFamily: theme.font.bodyBold, fontSize: 13, lineHeight: 17, color: homeInk.link },
  })
);
