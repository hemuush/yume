import { memo, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { todayPace } from './AllowanceTile';
import { ArcGauge } from './ArcGauge';
import { homeInk } from '@/theme/ink';
import { useStacked } from '@/hooks/useStacked';
import { tile } from '@/components/screenStyles';

/** The garden's pill is 36 tall: the rest of a full touch target lies around it. */
const GARDEN_SLOP = { top: 6, bottom: 6, left: 4, right: 4 };

/**
 * Today against the daily spending goal, and Suu's Garden, on one tile: a half ring fills as the day's spending nears
 * the goal. What is left, over the goal and its pencil, is one button that opens the goal sheet; the mint pill is the
 * way to the Garden, with the streak (the days in a row under the goal). With no goal set it invites one, saying too
 * what today can still take when the month's figures are handed to it (`free`), and the pill shows no number.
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
  const lineColor = alarm ? homeInk.negative : theme.colors.data;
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
    ? spentMinor > 0
      ? `${money(spentMinor)} spent of ${money(goalMinor)} goal`
      : `of ${money(goalMinor)} daily goal`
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
  // The one way to the garden from here, so it always names it; a streak of nothing adds no count.
  const gardenLabel =
    hasGoal && streak > 0 ? `Garden · ${streak} ${streak === 1 ? 'day' : 'days'}` : 'Garden';
  return (
    <View style={styles.wrap}>
      <View style={[styles.row, stacked && styles.stacked]}>
        <ArcGauge pct={filled} color={lineColor} width={56} />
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
          <Text style={[styles.title, alarm && styles.over]}>{title}</Text>
          <View style={styles.subRow}>
            <Text style={styles.sub}>{sub}</Text>
            {(hasGoal || pace) && <Feather name="edit-2" size={12} color={homeInk.link} />}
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
          hitSlop={GARDEN_SLOP}
          style={withPressed([styles.garden, stacked && styles.gardenStacked])}
        >
          <MaterialCommunityIcons name="sprout" size={18} color={homeInk.positive} />
          <Text style={styles.gardenText}>{gardenLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { ...tile(), borderRadius: theme.radius.xl, paddingVertical: 6 },
    // Short of room, the garden's pill takes the next line.
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
    stacked: { flexDirection: 'column', alignItems: 'flex-start', rowGap: 6 },
    main: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 128,
      minWidth: 128,
      minHeight: 44,
      justifyContent: 'center',
    },
    mainStacked: { flexGrow: 0, flexBasis: 'auto', minWidth: 0, alignSelf: 'stretch' },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      lineHeight: 20,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    over: { color: homeInk.negative },
    subRow: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', columnGap: 6 },
    sub: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
      fontVariant: ['tabular-nums'],
    },
    garden: {
      marginLeft: 'auto',
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      columnGap: 6,
      paddingLeft: 10,
      paddingRight: 14,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.incomeTint,
    },
    gardenStacked: { alignSelf: 'flex-start', marginLeft: 0 },
    gardenText: { fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 17, color: homeInk.positive },
  })
);
