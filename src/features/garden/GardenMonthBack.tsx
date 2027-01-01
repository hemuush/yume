import { StyleSheet, View } from 'react-native';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { Text } from '@/components/Text';
import { tile } from '@/components/screenStyles';
import { homeInk } from '@/theme/ink';
import { longMonth } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';
import { gardenFrame, useSceneHeight } from './gardenFrame';
import { gardenWeeks, type GardenMonth } from './gardenMonth';

/** The back of the garden card, laid out as its front is: the month so far as a count, and a tile with one dot a day. */
export function GardenMonthBack({ month, today }: { month: GardenMonth; today: string }) {
  const best = month.days.reduce((most, d) => Math.max(most, d.streakDays), 0);
  const height = useSceneHeight();
  const weeks = gardenWeeks(month);
  return (
    <View style={[gardenFrame.card, { height }]}>
      <Text style={styles.label}>{longMonth(today)} so far</Text>
      {month.counted > 0 ? (
        <>
          <Text style={styles.figure}>
            {month.kept} of {month.counted}
          </Text>
          <Text style={styles.sub}>days kept under your goal</Text>
        </>
      ) : (
        <Text style={styles.sub}>No tracked days yet</Text>
      )}
      <View style={styles.panel}>
        <View style={styles.dots}>
          {weeks.map((week, w) => (
            <View key={w} style={styles.week}>
              {week.map((d, i) => (
                <View
                  key={d?.date ?? `blank-${i}`}
                  style={[
                    styles.dot,
                    !d && styles.blank,
                    (d?.state === 'future' || d?.state === 'untracked') && styles.quiet,
                    d?.state === 'kept' && styles.kept,
                  ]}
                />
              ))}
            </View>
          ))}
        </View>
        {best > 0 && (
          <Text style={styles.label}>
            Longest run · {best} {best === 1 ? 'day' : 'days'}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    panel: {
      ...tile(),
      flexGrow: 1,
      marginTop: 20,
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    label: FIGURE_LABEL,
    figure: FIGURE,
    sub: FIGURE_SUB,
    dots: { gap: 6 },
    week: { flexDirection: 'row', gap: 6 },
    dot: { width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: homeInk.rest },
    blank: { borderColor: 'transparent' },
    quiet: { borderColor: homeInk.divider },
    kept: { backgroundColor: homeInk.positive, borderColor: homeInk.positive },
  })
);
