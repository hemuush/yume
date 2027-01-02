import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { parseLocalIsoDate } from '@/lib/date';
import { smoothPath } from '@/lib/smoothPath';
import { themedStyles } from '@/theme/themedStyles';
import type { ActivityDaySpend } from './homeActivity';

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The chart's height; its line stands between `TOP` (the dearest day) and `FOOT` (nothing spent). */
const HEIGHT = 38;
const TOP = 9;
const FOOT = 30;
/** How high a day with spending is drawn while amounts are hidden, as on Activity. */
const HIDDEN_SHARE = 0.25;

/**
 * The week's spending as one smooth line, a dot a day and today's the largest, in the logo's blue and coral. A day not here yet, or in the
 * neighbouring month, is a hollow dot at the foot. The letters under it say each day to a screen reader.
 */
export function WeekLine({ days, hideAmounts }: { days: ActivityDaySpend[]; hideAmounts: boolean }) {
  const [width, setWidth] = useState(0);
  const id = `week${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const peak = Math.max(1, ...days.map((d) => d.totalMinor));
  const points = days.map((day, i) => {
    const share = day.totalMinor <= 0 ? 0 : hideAmounts ? HIDDEN_SHARE : day.totalMinor / peak;
    return { day, x: ((i + 0.5) * width) / days.length, y: FOOT - share * (FOOT - TOP) };
  });
  const live = points.filter((p) => !p.day.blank);
  const line = smoothPath(live);
  const area =
    live.length > 1 ? `${line}L${live[live.length - 1].x} ${FOOT + 4}L${live[0].x} ${FOOT + 4}Z` : null;
  return (
    <View>
      <View
        style={styles.chart}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={theme.colors.primary} stopOpacity={0.45} />
                <Stop offset="1" stopColor={theme.colors.primary} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {area && <Path d={area} fill={`url(#${id})`} />}
            {live.length > 1 && (
              <Path d={line} fill="none" stroke={theme.colors.data} strokeWidth={2.5} strokeLinecap="round" />
            )}
            {points.map(({ day, x, y }) =>
              day.blank ? (
                <Circle
                  key={day.key}
                  cx={x}
                  cy={FOOT}
                  r={3}
                  fill="none"
                  stroke={theme.colors.track}
                  strokeWidth={2}
                />
              ) : day.today ? (
                <Circle
                  key={day.key}
                  cx={x}
                  cy={y}
                  r={7}
                  fill={theme.colors.coral}
                  stroke={theme.colors.surface}
                  strokeWidth={2}
                />
              ) : (
                <Circle
                  key={day.key}
                  cx={x}
                  cy={y}
                  r={3.5}
                  fill={theme.colors.surface}
                  stroke={theme.colors.data}
                  strokeWidth={2}
                />
              )
            )}
          </Svg>
        )}
      </View>
      <View style={styles.days}>
        {days.map((day) => {
          const weekday = parseLocalIsoDate(day.key).getDay();
          return (
            <View
              key={day.key}
              style={styles.day}
              accessible
              accessibilityLabel={[
                day.today ? 'Today' : DAY_NAME[weekday],
                !day.blank && !hideAmounts && formatMoney(day.totalMinor),
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <View style={[styles.mark, day.today && styles.markOn]}>
                <Text style={[styles.letter, day.today && styles.letterOn]} maxFontSizeMultiplier={1.5}>
                  {DAY_LETTER[weekday]}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chart: { height: HEIGHT, marginTop: 4 },
    days: { flexDirection: 'row', marginTop: 2 },
    day: { flex: 1, minWidth: 0, alignItems: 'center' },
    mark: {
      minWidth: 24,
      minHeight: 24,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    markOn: { backgroundColor: theme.colors.picked },
    letter: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      color: theme.colors.textSecondary,
    },
    letterOn: { fontFamily: theme.font.bodyBold, color: theme.colors.onPicked },
  })
);
