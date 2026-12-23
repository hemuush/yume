import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';
import { smoothPath } from '@/lib/smoothPath';

const H = 58;
const EDGE = 5;

/**
 * What is left of the month's budgets, day by day, against the straight dashed line that would use them up exactly on
 * the last day: above it there is room, below it the money is going too fast. Decorative; the card says the figures.
 */
export function LeftTrend({
  trend,
  daysInMonth,
  color = homeInk.link,
}: {
  /** What was left before the month and at the end of each day so far. */
  trend: number[];
  daysInMonth: number;
  color?: string;
}) {
  const id = useId().replace(/\W/g, '');
  const [width, setWidth] = useState(WIDTH);
  const top = Math.max(1, ...trend);
  const x = (day: number) => (day / daysInMonth) * (width - EDGE);
  const y = (left: number) => H - 1 - (left / top) * (H - 1 - EDGE);
  const points = trend.map((left, day) => ({ x: x(day), y: y(left) }));
  const line = smoothPath(points);
  const end = points[points.length - 1];
  return (
    <View
      style={styles.box}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={H}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0.2} />
            <Stop offset="1" stopColor={color} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        <Path d={`${line}L${end.x.toFixed(1)} ${H - 1}L0 ${H - 1}Z`} fill={`url(#${id})`} />
        <Line
          x1={0}
          y1={y(trend[0])}
          x2={x(daysInMonth)}
          y2={H - 1}
          stroke={homeInk.secondary}
          strokeWidth={1}
          strokeDasharray="2 4"
          strokeOpacity={0.7}
        />
        <Path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
        <Circle cx={end.x} cy={end.y} r={3.5} fill={color} />
      </Svg>
    </View>
  );
}

/** Until it is measured. */
const WIDTH = 184;

const styles = themedStyles(() => StyleSheet.create({ box: { flex: 1, minWidth: 0, height: H } }));
