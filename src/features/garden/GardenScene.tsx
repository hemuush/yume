import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { Text } from '@/components/Text';
import { SuuIllustration } from '@/components/SuuIllustration';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { shortWeekday } from '@/lib/dateLabels';
import { stageForStreak, stageLabel } from '@/lib/gardenGrowth';
import type { DailyGoalStreakPoint } from '@/db/reports';
import { themedStyles } from '@/theme/themedStyles';
import { gardenFrame, SCENE_HEIGHT, useSceneHeight } from './gardenFrame';
import { GardenPlant } from './GardenPlant';

/** The pots stand five to a row, so their labels stop growing here instead of breaking mid-word. */
const POT_FONT_SCALE = 1.5;
const RING_R = 23;
const RING = 2 * Math.PI * RING_R;

/**
 * The garden itself: a sky, two hills and the last few days' plants standing on the soil, today's the tallest.
 * Suu's note is a bubble in the sky; the sun in the corner is today's allowance, its ring filling as the day's
 * spending nears the goal (left out while amounts are hidden).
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
  // The ring stops at full; the label says how far past the goal the day is.
  const used = Math.min(1, share);
  const over = spentMinor > goalMinor;
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={[gardenFrame.card, styles.scene, { height }]}
    >
      <Svg
        width="100%"
        height={height}
        viewBox={`0 0 372 ${SCENE_HEIGHT}`}
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Ellipse cx={86} cy={96} rx={30} ry={9} fill={theme.colors.surface} opacity={0.85} />
        <Ellipse cx={106} cy={88} rx={20} ry={9} fill={theme.colors.surface} opacity={0.85} />
        <Ellipse cx={250} cy={120} rx={26} ry={8} fill={theme.colors.surface} opacity={0.85} />
        <Ellipse cx={268} cy={112} rx={16} ry={8} fill={theme.colors.surface} opacity={0.85} />
        <Path
          d="M0 196 C70 158 130 158 200 186 C260 210 320 178 372 168 V296 H0z"
          fill={theme.colors.idSage}
          opacity={0.55}
        />
        <Path
          d="M0 232 C80 206 150 216 220 232 C290 248 336 226 372 220 V296 H0z"
          fill={theme.colors.idSage}
          opacity={0.9}
        />
      </Svg>
      {showSun && (
        <View
          style={styles.sun}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Spent ${Math.round(share * 100)}% of today’s goal`}
        >
          <Svg width={50} height={50} viewBox="0 0 50 50" style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={25} cy={25} r={24} fill={theme.colors.gold} opacity={0.35} />
            <Circle cx={25} cy={25} r={18} fill={theme.colors.gold} />
            <Circle cx={25} cy={25} r={RING_R} fill="none" stroke={homeInk.divider} strokeWidth={3} />
            <Circle
              cx={25}
              cy={25}
              r={RING_R}
              fill="none"
              stroke={over ? homeInk.negative : homeInk.positive}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={`${RING * used} ${RING}`}
            />
          </Svg>
        </View>
      )}
      <View style={[styles.bubble, !showSun && styles.bubbleWide]}>
        <SuuIllustration size={16} pose={suuPose} />
        <Text style={styles.bubbleText}>
          <Text style={styles.bubbleLabel}>Suu says</Text> · {note}
        </Text>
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
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    scene: theme.shadow.card,
    sun: { position: 'absolute', right: 16, top: 14, width: 50, height: 50 },
    bubble: {
      position: 'absolute',
      left: 14,
      top: 14,
      right: 84,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
      borderBottomRightRadius: 18,
      borderBottomLeftRadius: 6,
      backgroundColor: theme.colors.surface,
    },
    bubbleWide: { right: 14 },
    bubbleText: { flex: 1, fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: homeInk.text },
    bubbleLabel: { fontFamily: theme.font.roundedMedium },
    bed: {
      position: 'absolute',
      left: 10,
      right: 10,
      bottom: 14,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
    },
    pot: { flex: 1, alignItems: 'center', minWidth: 0 },
    soil: {
      width: 50,
      height: 9,
      borderRadius: 5,
      marginTop: -6,
      backgroundColor: theme.colors.inkWash,
    },
    soilToday: { width: 64 },
    dayLabel: { marginTop: 5, fontFamily: theme.font.bodyMedium, fontSize: 12, color: homeInk.text },
    dayLabelToday: { fontFamily: theme.font.bodyBold, color: homeInk.link },
    daySub: { fontFamily: theme.font.body, fontSize: 11, color: homeInk.secondary },
  })
);
