import { View, StyleSheet } from 'react-native';
import { SoftLight } from '@/components/SoftLight';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { Text } from '@/components/Text';
import { SuuIllustration } from '@/components/SuuIllustration';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { shortWeekday } from '@/lib/dateLabels';
import { stageForStreak, stageLabel } from '@/lib/gardenGrowth';
import type { DailyGoalStreakPoint } from '@/db/reports';
import { themedStyles } from '@/theme/themedStyles';
import { gardenFrame, useSceneHeight } from './gardenFrame';
import { GardenPlant } from './GardenPlant';

/** The pots stand five to a row, so their labels stop growing here instead of breaking mid-word. */
const POT_FONT_SCALE = 1.5;

/**
 * The garden itself: the streak as the screen's figure with Suu's note under it, then the last few days' plants on
 * their soil, today's the tallest. The fine line at the foot is today's allowance, filling as the day's spending
 * nears the goal (left out while amounts are hidden).
 */
export function GardenScene({
  days,
  today,
  note,
  spentMinor,
  goalMinor,
  showSun,
  suuPose,
}: {
  days: DailyGoalStreakPoint[];
  today: string;
  note: string;
  spentMinor: number;
  goalMinor: number;
  showSun: boolean;
  suuPose: 'default' | 'sleepy';
}) {
  const height = useSceneHeight();
  const share = goalMinor > 0 ? Math.max(0, spentMinor / goalMinor) : 0;
  // The line stops at full; the label says how far past the goal the day is.
  const used = Math.min(1, share);
  const over = spentMinor > goalMinor;
  const streak = days.length > 0 ? days[days.length - 1].streakDays : null;
  return (
    <View testID="garden-scene" style={[gardenFrame.card, styles.scene, { minHeight: height }]}>
      <View>
        <SoftLight />
        <Text style={styles.label}>Streak</Text>
        <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit>
          {streak === null ? '–' : `${streak} ${streak === 1 ? 'day' : 'days'}`}
        </Text>
        <View style={styles.note}>
          <SuuIllustration size={16} pose={suuPose} />
          <Text style={styles.noteText}>
            <Text style={styles.noteLabel}>Suu says</Text> · {note}
          </Text>
        </View>
      </View>
      <View style={styles.bed}>
        {days.map((point) => {
          const isToday = point.date === today;
          const stage = stageForStreak(point.streakDays);
          const label = isToday ? 'Today' : shortWeekday(point.date);
          const sub =
            point.streakDays > 0 ? `${point.streakDays} ${point.streakDays === 1 ? 'day' : 'days'}` : 'seed';
          return (
            <View
              key={point.date}
              style={styles.pot}
              accessible
              accessibilityLabel={`${label}: ${stageLabel(stage)}, ${
                point.streakDays > 0 ? `${point.streakDays} day streak` : 'no streak'
              }`}
            >
              <GardenPlant
                stage={stage}
                size={isToday ? 78 : 58}
                animKey={isToday ? `garden:${point.date}` : undefined}
              />
              <View style={[styles.soil, isToday && styles.soilToday]} />
              <Text
                maxFontSizeMultiplier={POT_FONT_SCALE}
                style={[styles.dayLabel, isToday && styles.dayLabelToday]}
              >
                {label}
              </Text>
              <Text maxFontSizeMultiplier={POT_FONT_SCALE} style={styles.daySub}>
                {sub}
              </Text>
            </View>
          );
        })}
      </View>
      {showSun && (
        <View
          style={styles.track}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Spent ${Math.round(share * 100)}% of today’s goal`}
        >
          <View style={[styles.fill, over && styles.fillOver, { width: `${used * 100}%` }]} />
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    scene: { justifyContent: 'space-between', gap: 16 },
    label: FIGURE_LABEL,
    figure: FIGURE,
    note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    noteText: { ...FIGURE_SUB, flexShrink: 1 },
    noteLabel: { fontFamily: theme.font.bodyMedium },
    bed: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    pot: { flex: 1, alignItems: 'center', minWidth: 0 },
    soil: { width: 44, height: 2, backgroundColor: theme.colors.borderSoft },
    soilToday: { width: 56, backgroundColor: theme.colors.today },
    dayLabel: {
      marginTop: 5,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 16,
      color: homeInk.text,
    },
    dayLabelToday: { fontFamily: theme.font.bodyBold, color: homeInk.text },
    track: { height: 2, backgroundColor: theme.colors.divider },
    fill: { height: 2, backgroundColor: theme.colors.data },
    fillOver: { backgroundColor: theme.colors.expenseText },
    daySub: { fontFamily: theme.font.body, fontSize: 11, color: homeInk.secondary },
  })
);
