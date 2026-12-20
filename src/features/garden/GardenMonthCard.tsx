import { withPressed } from '@/lib/pressed';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { longMonthYear, longMonth } from '@/lib/dateLabels';
import { stageForStreak } from '@/lib/gardenGrowth';
import { homeInk } from '@/features/home/homeInk';
import { GardenMonth } from './gardenMonth';
import { GardenPlant } from './GardenPlant';
import { showAlert } from '@/components/AppDialog';
import { themedStyles } from '@/theme/themedStyles';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * The garden's month as a garden: each day shows the plant it grew, from the streak it ended on (a missed day is
 * back to a seed), with today outlined, days before the first expense blank and days still to come faint. The
 * seven columns share the card's width.
 */
export function GardenMonthCard({ month, today }: { month: GardenMonth; today: string }) {
  const cells: (GardenMonth['days'][number] | null)[] = [...Array(month.lead).fill(null), ...month.days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.month}>{longMonth(today)}</Text>
        {month.counted > 0 && (
          <View style={[styles.chip, month.kept > 0 && styles.chipOk]}>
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
                  style={withPressed([
                    styles.cell,
                    d.today && styles.today,
                    d.state === 'future' && styles.faint,
                  ])}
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
                        decorative
                      />
                    )}
                  </View>
                  <Text style={[styles.day, d.today && styles.dayToday]}>{d.day}</Text>
                </Pressable>
              ) : (
                <View key={`blank-${i}`} style={styles.cell} />
              )
            )}
          </View>
        ))}
      </View>
      <Text style={styles.caption}>
        Each day grows from the streak it ended on. A day over the goal starts again from a seed.
      </Text>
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
      marginHorizontal: SCREEN.gutter + 6,
      marginTop: 10,
      marginBottom: 6,
    },
    month: { flexShrink: 1, fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    chip: {
      maxWidth: '100%',
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 12,
      backgroundColor: homeInk.chip,
    },
    chipOk: { backgroundColor: theme.colors.incomeTint },
    chipText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: homeInk.link },
    chipTextOk: { color: theme.colors.incomeText },
    card: {
      marginHorizontal: SCREEN.gutter,
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderRadius: 22,
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      ...theme.shadow.card,
    },
    row: { flexDirection: 'row' },
    weekday: {
      flex: 1,
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textMuted,
      marginBottom: 2,
    },
    cell: {
      flex: 1,
      minHeight: 48,
      minWidth: 0,
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingBottom: 2,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    plant: { height: 28, justifyContent: 'flex-end', alignItems: 'center' },
    today: { backgroundColor: homeInk.chip, borderColor: homeInk.link },
    faint: { opacity: 0.4 },
    day: { fontFamily: theme.font.body, fontSize: 10.5, lineHeight: 13, color: theme.colors.textSecondary },
    dayToday: { fontFamily: theme.font.bodyBold, color: homeInk.link },
    caption: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textMuted,
      marginHorizontal: SCREEN.gutter + 6,
      marginTop: 8,
    },
  })
);
