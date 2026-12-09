import { View, StyleSheet } from 'react-native';
import { themedStyles } from '@/theme/themedStyles';
import Svg, { Circle, Defs, Line, RadialGradient, Stop } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { homeInk } from './homeInk';
import { daysInMonthOf, dialTicks } from './dialTicks';

const VIEW = 290;
const CENTER = VIEW / 2;
const RADIUS = 122;
export const MONTH_DIAL_SIZE = 132;
export const BALANCE_DIAL_SIZE = 168;

/**
 * The month as a ring of ticks, one per day starting at the top and running clockwise. A tick's length is what was
 * spent that day, today's is coral, days still to come are short and faint, and a small ring outside marks each day a
 * bill falls due. At larger text sizes the balance moves out of the ring.
 */
export function MonthDial({
  daily,
  today,
  billDays = [],
  currentMonth,
  progressLabel,
  balance,
}: {
  daily: { date: string; totalMinor: number }[];
  /** The day the ring counts up to: today, or the month's last day for a past month. */
  today: string;
  /** Day numbers (1–31) with a bill due this month. */
  billDays?: number[];
  currentMonth: boolean;
  progressLabel: string;
  balance?: React.ReactNode;
}) {
  const size = balance ? BALANCE_DIAL_SIZE : MONTH_DIAL_SIZE;
  const ink = homeInk;
  const ticks = dialTicks(daily, today);
  const total = daysInMonthOf(today);
  const bills = new Set(billDays);
  return (
    <View style={[styles.dial, { width: size, height: size }]}>
      <View pointerEvents="none" style={[styles.disc, { backgroundColor: ink.disc }]} />
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${VIEW} ${VIEW}`}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${progressLabel}. Longer ticks show higher daily spending.${bills.size ? ' Dots mark bills due.' : ''}`}
      >
        <Defs>
          <RadialGradient id="dialGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={ink.glow} stopOpacity={ink.glowOpacity} />
            <Stop offset="1" stopColor={ink.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={CENTER} cy={CENTER} r={CENTER} fill="url(#dialGlow)" />
        {ticks.map((t) => {
          const isToday = currentMonth && t.state === 'today';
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
              stroke={isToday ? ink.today : t.state === 'future' ? ink.rest : ink.tick}
              strokeWidth={isToday ? 4 : 2.6}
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
                r={3.5}
                fill={theme.colors.dueInk}
              />
            );
          })}
      </Svg>
      {balance && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.center]}>
          {balance}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dial: { alignSelf: 'center' },
    disc: { position: 'absolute', left: '19%', right: '19%', top: '19%', bottom: '19%', borderRadius: 999 },
    center: { justifyContent: 'center', paddingHorizontal: 24 },
  })
);
