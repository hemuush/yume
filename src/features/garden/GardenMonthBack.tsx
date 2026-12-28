import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { longMonth } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';
import { gardenFrame, SCENE_HEIGHT, useSceneHeight } from './gardenFrame';
import { gardenWeeks, type GardenMonth } from './gardenMonth';

/** The back of the garden card: the month so far, as a count and one dot a day. */
export function GardenMonthBack({ month, today }: { month: GardenMonth; today: string }) {
  const best = month.days.reduce((most, d) => Math.max(most, d.streakDays), 0);
  const height = useSceneHeight();
  const weeks = gardenWeeks(month);
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={[gardenFrame.card, styles.back, { height }]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 372 ${SCENE_HEIGHT}`}
        preserveAspectRatio="none"
        style={styles.hill}
      >
        <Path d="M0 262C80 244 150 252 220 264C290 278 336 256 372 250V296H0z" fill={theme.colors.idSage} />
      </Svg>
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
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    back: { alignItems: 'center', justifyContent: 'center', gap: 4 },
    hill: { position: 'absolute', left: 0, top: 0 },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.roundedBold,
      fontSize: 40,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    sub: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    dots: { gap: 6, marginVertical: 8 },
    week: { flexDirection: 'row', gap: 6 },
    dot: { width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: homeInk.rest },
    blank: { borderColor: 'transparent' },
    quiet: { borderColor: homeInk.divider },
    kept: { backgroundColor: homeInk.positive, borderColor: homeInk.positive },
  })
);
