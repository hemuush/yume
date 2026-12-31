import { memo, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { SuuIllustration } from '@/components/SuuIllustration';
import { GoalRing } from '@/components/GoalRing';
import { Skeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import { todayPace } from './AllowanceTile';
import { homeInk } from '@/theme/ink';
import { useStacked } from '@/hooks/useStacked';

/** Share of the goal at which the ring turns amber: close, but not over. */
const NEAR = 0.85;

/**
 * The bottom of Home's month card: today against the daily spending goal, and Suu's Garden. The left half is one
 * button (a ring around the sun or Suu that fills as the day's spending nears the goal, what is left, and the goal with a pencil)
 * that opens the goal sheet; the right half is the garden's streak and opens the Garden. With no goal set it invites
 * one, saying too what today can still take when the month's figures are handed to it (`free`), and the streak shows
 * no number. It takes the room the allowance bar used to.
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
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const money = (minor: number) => formatMaskableMoney(minor, { masked: hideAmounts });
  const hasGoal = goalMinor != null && goalMinor > 0;
  const share = hasGoal ? spentMinor / goalMinor : 0;
  const over = hasGoal && spentMinor > goalMinor;
  const pace = !hasGoal && free ? todayPace(free.spentMinor, free.budgetMinor) : null;
  const alarm = over || !!pace?.alarm;
  const ringColor = alarm ? homeInk.negative : share >= NEAR ? theme.colors.warnInk : homeInk.tick;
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
  return (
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
        <View style={styles.ring}>
          <GoalRing percent={Math.min(100, (pace ? pace.share : share) * 100)} color={ringColor} size={36} />
          <View style={styles.suu} pointerEvents="none">
            {hasGoal && streak > 0 ? (
              <SuuIllustration size={21} />
            ) : (
              <Feather name="sun" size={14} color={homeInk.link} />
            )}
          </View>
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, alarm && styles.over]}>{title}</Text>
          <View style={styles.subRow}>
            <Text style={styles.sub}>{sub}</Text>
            {(hasGoal || pace) && <Feather name="edit-2" size={11} color={homeInk.faint} />}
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
        style={withPressed([styles.garden, stacked && styles.gardenStacked])}
      >
        <MaterialCommunityIcons name="sprout" size={15} color={homeInk.positive} />
        <View>
          <Text style={styles.gardenText}>{gardenLabel}</Text>
          {/* On its own line, so the figures beside it keep their room on a narrow phone. */}
          {counted && <Text style={styles.gardenSub}>under goal</Text>}
        </View>
      </Pressable>
    </View>
  );
});

/** The same card while Home loads, as tall as the real one so nothing under it moves. */
export function TodayRowSkeleton() {
  const stacked = useStacked();
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      <View style={[styles.main, stacked && styles.mainStacked]}>
        <Skeleton width={36} height={36} circle />
        <View style={styles.skeletonCopy}>
          <Skeleton width={110} height={14} radius={4} />
          <Skeleton width={80} height={11} radius={4} />
        </View>
      </View>
      <View style={[styles.garden, stacked && styles.gardenStacked]}>
        <Skeleton width={56} height={14} radius={4} />
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    stacked: { flexDirection: 'column', alignItems: 'stretch' },
    main: { flex: 1, minWidth: 0, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10 },
    mainStacked: { flex: 0 },
    ring: { width: 36, height: 36 },
    suu: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    copy: { flex: 1, minWidth: 0 },
    skeletonCopy: { gap: 6 },
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 19,
      letterSpacing: -0.2,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    over: { color: homeInk.negative },
    subRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    sub: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    garden: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 4,
    },
    gardenStacked: { alignSelf: 'flex-start' },
    gardenSub: { fontFamily: theme.font.body, fontSize: 11, color: homeInk.positive },
    gardenText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.positive },
  })
);
