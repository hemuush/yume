import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SuuIllustration } from '@/components/SuuIllustration';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMaskableMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedValue } from '@/theme/themedStyles';
import { homeInk } from './homeInk';
import { DayRing } from './DayRing';
import { useStacked } from '@/hooks/useStacked';

/** Share of the goal at which the ring turns amber: close, but not over. */
const NEAR = 0.85;

const RING = 36;

/**
 * The first row of Home's card, over the next bill: today against the daily spending goal, and Suu's Garden. The left half is one
 * button (a ring around the sun or Suu that fills as the day's spending nears the goal, what is left, and the goal)
 * that opens the goal sheet; the right half is the garden's streak and opens the Garden. With no goal set it invites
 * one, and the streak shows no number.
 */
export const TodayRow = memo(function TodayRow({
  goalMinor,
  spentMinor,
  streakDays,
  onEditGoal,
  onOpenGarden,
}: {
  goalMinor: number | null;
  /** What went out today. */
  spentMinor: number;
  /** The days in a row under the goal; null while unknown or with no goal. */
  streakDays: number | null;
  onEditGoal: () => void;
  onOpenGarden: () => void;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const money = (minor: number) => formatMaskableMoney(minor, { masked: hideAmounts });
  const hasGoal = goalMinor != null && goalMinor > 0;
  const share = hasGoal ? spentMinor / goalMinor : 0;
  const over = hasGoal && spentMinor > goalMinor;
  const ringColor = over ? homeInk.today : share >= NEAR ? theme.colors.warnInk : homeInk.tick;
  const title = !hasGoal
    ? 'Set a daily goal'
    : over
      ? `${money(spentMinor - goalMinor)} over today`
      : `${money(goalMinor - spentMinor)} left today`;
  const sub = hasGoal ? `of ${money(goalMinor)} daily goal` : 'A plant for each day under it';
  const streak = streakDays ?? 0;
  const gardenLabel = hasGoal && streakDays != null ? `${streak} ${streak === 1 ? 'day' : 'days'}` : 'Garden';
  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hasGoal ? `${title}, ${sub}. Edit daily goal` : 'Set a daily goal'}
        onPress={onEditGoal}
        style={withPressed([styles.main, stacked && styles.mainStacked])}
      >
        <View style={styles.ring}>
          <DayRing share={hasGoal ? share : 0} color={ringColor} size={RING} />
          <View style={styles.suu} pointerEvents="none">
            {hasGoal && streak > 0 ? (
              <SuuIllustration size={20} animate={false} />
            ) : (
              <Feather name="sun" size={14} color={homeInk.link} />
            )}
          </View>
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, over && styles.over]}>{title}</Text>
          <Text style={styles.sub}>{sub}</Text>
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
        <MaterialCommunityIcons name="sprout" size={15} color={homeInk.secondary} />
        <Text style={styles.gardenText}>{gardenLabel}</Text>
      </Pressable>
    </View>
  );
});

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 14,
      paddingVertical: 7,
    },
    stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingBottom: 10 },
    main: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
    mainStacked: { flex: 0, paddingVertical: 8 },
    // As wide as a date tile, so the words line up with the bills under them.
    ring: { width: 40, height: RING, alignItems: 'center' },
    suu: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 19,
      letterSpacing: -0.2,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    over: { color: homeInk.negative },
    sub: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: homeInk.secondary,
    },
    garden: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 4,
    },
    gardenStacked: { alignSelf: 'flex-start' },
    gardenText: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
  })
);
