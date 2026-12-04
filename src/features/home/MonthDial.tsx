import { View, StyleSheet } from 'react-native';
import { themedStyles } from '@/theme/themedStyles';
import Svg, { Circle, Line } from 'react-native-svg';
import { homeInk } from './homeInk';
import { daysInMonthOf, dialTicks } from './dialTicks';

const VIEW = 290;
const CENTER = VIEW / 2;
const RADIUS = 122;

/**
 * The month as a ring of ticks, one per day starting at the top and running clockwise. A tick's length is what was
 * spent that day, today's is coral, days still to come are short and faint, and a small ring outside marks each day a
 * bill falls due. The figure goes in the middle (children), so the ring reads as part of the number rather than a chart.
 */
export function MonthDial({
  daily,
  today,
  billDays = [],
  size = 226,
  label,
  children,
}: {
  daily: { date: string; totalMinor: number }[];
  /** The day the ring counts up to: today, or the month's last day for a past month. */
  today: string;
  /** Day numbers (1–31) with a bill due this month. */
  billDays?: number[];
  size?: number;
  /** Spoken description of the ring. */
  label: string;
  children?: React.ReactNode;
}) {
  const ink = homeInk;
  const ticks = dialTicks(daily, today);
  const total = daysInMonthOf(today);
  const bills = new Set(billDays);
  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <View pointerEvents="none" style={[styles.disc, { backgroundColor: ink.disc }]} />
      <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
        {ticks.map((t) => {
          const angle = -Math.PI / 2 + ((t.day - 1) / total) * 2 * Math.PI;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const inner = RADIUS - t.length;
          return (
            <Line
              key={t.day}
              x1={CENTER + cos * inner}
              y1={CENTER + sin * inner}
              x2={CENTER + cos * RADIUS}
              y2={CENTER + sin * RADIUS}
              stroke={t.state === 'today' ? ink.today : t.state === 'past' ? ink.tick : ink.rest}
              strokeWidth={t.state === 'today' ? 3 : 2.1}
              strokeLinecap="round"
            />
          );
        })}
        {ticks
          .filter((t) => bills.has(t.day))
          .map((t) => {
            const angle = -Math.PI / 2 + ((t.day - 1) / total) * 2 * Math.PI;
            return (
              <Circle
                key={`b${t.day}`}
                cx={CENTER + Math.cos(angle) * (RADIUS + 9)}
                cy={CENTER + Math.sin(angle) * (RADIUS + 9)}
                r={2.6}
                fill="none"
                stroke={ink.today}
                strokeWidth={1.6}
              />
            );
          })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    disc: { position: 'absolute', left: '19%', right: '19%', top: '19%', bottom: '19%', borderRadius: 999 },
    center: { alignItems: 'center', justifyContent: 'center' },
  })
);
