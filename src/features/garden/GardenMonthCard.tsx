import { withPressed } from '@/lib/pressed';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { AccentDot } from '@/components/AccentDot';
import { SCREEN, tile } from '@/components/screenStyles';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { longMonthYear, longMonth } from '@/lib/dateLabels';
import { stageForStreak } from '@/lib/gardenGrowth';
import { homeInk } from '@/theme/ink';
import { gardenWeeks, type GardenMonth } from './gardenMonth';
import { GardenPlant } from './GardenPlant';
import { showAlert } from '@/components/AppDialog';
import { themedStyles } from '@/theme/themedStyles';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * The garden's month as a garden: each day shows the plant it grew, from the streak it ended on (a missed day is
 * back to a seed), with the accent dot under today, days before the first expense blank and days still to come faint. The
 * seven columns share the card's width.
 */
export function GardenMonthCard({ month, today }: { month: GardenMonth; today: string }) {
  const weeks = gardenWeeks(month);
  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.month} accessibilityRole="header">
          {longMonth(today)}
        </Text>
        {month.counted > 0 && (
          <View style={styles.chip}>
            <Text style={[styles.chipText, month.kept > 0 && styles.chipTextOk]}>
              {month.kept} of {month.counted} kept
            </Text>
          </View>
        )}
      </View>
      <View style={styles.card}>
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {WEEKDAYS.map((d, i) => (
            <Text key={i} style={styles.weekday}>
              {d}
            </Text>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={styles.row}>
            {week.map((d, i) =>
              d ? (
                <Pressable
                  key={d.date}
                  style={withPressed([styles.cell, d.state === 'future' && styles.faint])}
                  accessible
                  accessibilityRole="button"
                  disabled={d.state === 'future'}
                  accessibilityState={{ disabled: d.state === 'future' }}
                  onPress={() =>
                    showAlert(
                      `${d.day} ${longMonthYear(today)}`,
                      `${d.state === 'kept' ? 'Kept under the daily goal.' : d.state === 'missed' ? 'Over the daily goal.' : 'No tracked spending yet.'}${d.today ? ' Today is still in progress; its result can change.' : ''}`
                    )
                  }
                  accessibilityLabel={`${d.day}${d.today ? ', today' : ''}: ${
                    d.state === 'kept'
                      ? 'kept under the goal'
                      : d.state === 'missed'
                        ? 'over the goal'
                        : d.state === 'future'
                          ? 'still to come'
                          : 'not tracked yet'
                  }`}
                >
                  <View style={styles.plant}>
                    {(d.state === 'kept' || d.state === 'missed') && (
                      <GardenPlant
                        stage={d.state === 'kept' ? stageForStreak(d.streakDays) : 'seed'}
                        size={22}
                      />
                    )}
                  </View>
                  <Text style={[styles.day, d.today && styles.dayToday]}>{d.day}</Text>
                  {d.today && <AccentDot style={styles.today} />}
                </Pressable>
              ) : (
                <View key={`blank-${i}`} style={styles.cell} />
              )
            )}
          </View>
        ))}
      </View>
      <Text style={styles.caption}>A day over the goal starts again from a seed.</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      rowGap: 6,
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    month: { ...SECTION_TITLE, flexShrink: 1 },
    chip: { maxWidth: '100%' },
    chipText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.link },
    chipTextOk: { color: theme.colors.incomeText },
    card: { ...tile(), marginHorizontal: SCREEN.gutter, paddingTop: 12, paddingBottom: 8 },
    row: { flexDirection: 'row' },
    weekday: {
      flex: 1,
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      color: theme.colors.textMuted,
      marginBottom: 4,
    },
    cell: {
      flex: 1,
      minHeight: 48,
      minWidth: 0,
      alignItems: 'center',
      justifyContent: 'flex-end',
      // Room under the number for today's dot.
      paddingBottom: 9,
    },
    plant: { height: 28, justifyContent: 'flex-end', alignItems: 'center' },
    today: { position: 'absolute', bottom: 1 },
    faint: { opacity: 0.4 },
    day: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 13, color: theme.colors.textSecondary },
    dayToday: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    caption: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginHorizontal: SCREEN.gutter,
      marginTop: 8,
    },
  })
);
