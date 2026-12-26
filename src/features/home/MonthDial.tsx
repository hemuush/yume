import { Fragment, useLayoutEffect } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { themedStyles } from '@/theme/themedStyles';
import Svg, { Circle, Defs, Line, RadialGradient, Stop } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { daysInMonthOf, dialTicks } from './dialTicks';
import { DURATIONS } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useContentWidth } from '@/components/ColumnFrame';

const VIEW = 290;
const CENTER = VIEW / 2;
const RADIUS = 122;
export const MONTH_DIAL_SIZE = 132;
export const BALANCE_DIAL_SIZE = 220;
const MAX_BALANCE_DIAL_SIZE = 236;
/** The page and card margins, the gap, and the narrowest column of figures beside the ring. */
const BESIDE_DIAL = 160;
/** How far the picked day's tick stands out of the ring, and how far each tick's shade falls below it. */
const LIFT = 5;
const SHADE_DROP = 3.5;
/** While the ring draws in, how many days' worth of the sweep one tick takes to reach full strength. */
const FADE_DAYS = 8;

const AnimatedLine = Animated.createAnimatedComponent(Line);

/** The ring around the balance grows with the phone, as far as the figures beside it allow. */
export function useBalanceDialSize() {
  return Math.min(MAX_BALANCE_DIAL_SIZE, Math.max(BALANCE_DIAL_SIZE, useContentWidth() - BESIDE_DIAL));
}

/** One day's line, from the rim inwards. */
function Tick({
  angle,
  outer,
  length,
  drop = 0,
  color,
  width,
  day,
  total,
  shown,
}: {
  angle: number;
  outer: number;
  length: number;
  drop?: number;
  color: string;
  width: number;
  day: number;
  total: number;
  /** 0 to 1 as the ring draws in, clockwise from the 1st. */
  shown: SharedValue<number>;
}) {
  const fade = useAnimatedProps(() => ({
    strokeOpacity: Math.min(1, Math.max(0, (shown.get() * (total + FADE_DAYS) - (day - 1)) / FADE_DAYS)),
  }));
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x2 = CENTER + cos * outer;
  const y2 = CENTER + sin * outer + drop;
  return (
    <AnimatedLine
      animatedProps={fade}
      x1={x2 - cos * length}
      y1={y2 - sin * length}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
    />
  );
}

/**
 * The month as a ring of ticks (tap a day to read it), one per day starting at the top and running clockwise. A tick's length is what was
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
  selectedDay = null,
  onSelectDay,
  dayLabel,
}: {
  daily: { date: string; totalMinor: number }[];
  /** The day the ring counts up to: today, or the month's last day for a past month. */
  today: string;
  /** Day numbers (1–31) with a bill due this month. */
  billDays?: number[];
  currentMonth: boolean;
  progressLabel: string;
  balance?: React.ReactNode;
  /** The day picked on the ring; its tick is drawn dark and the figure in the middle speaks for it. */
  selectedDay?: number | null;
  /** Tapping a day (a day already spent, not one to come) picks it, tapping it again clears it. */
  onSelectDay?: (day: number) => void;
  /** What a screen reader says for a day ("Wed 9 Dec, ₹1,200 spent"). */
  dayLabel?: (day: number) => string;
}) {
  const balanceSize = useBalanceDialSize();
  const size = balance ? balanceSize : MONTH_DIAL_SIZE;
  const reduceMotion = useReduceMotion();
  const month = today.slice(0, 7);
  // The ring draws in clockwise, a day at a time, when it opens and when the month changes. Set before the first
  // paint so it never flashes full; with reduced motion it is simply there.
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  useLayoutEffect(() => {
    if (reduceMotion) {
      shown.set(1);
      return;
    }
    shown.set(0);
    shown.set(withTiming(1, { duration: DURATIONS.ringDraw, easing: Easing.linear }));
  }, [month, reduceMotion, shown]);
  const ink = homeInk;
  const ticks = dialTicks(daily, today);
  const total = daysInMonthOf(today);
  const bills = new Set(billDays);
  return (
    <View style={[styles.dial, { width: size, height: size }]}>
      <View>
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
            const picked = t.day === selectedDay;
            const line = {
              angle: -Math.PI / 2 + ((t.day - 1) / total) * 2 * Math.PI,
              outer: picked ? RADIUS + LIFT : RADIUS,
              length: picked ? t.length + LIFT : t.length,
              width: isToday || picked ? 5 : 3.4,
            };
            return (
              <Fragment key={t.day}>
                {t.state !== 'future' && (
                  <Tick
                    {...line}
                    drop={picked ? SHADE_DROP * 2 : SHADE_DROP}
                    color={ink.shade}
                    day={t.day}
                    total={total}
                    shown={shown}
                  />
                )}
                <Tick
                  {...line}
                  color={picked ? ink.text : isToday ? ink.today : t.state === 'future' ? ink.rest : ink.tick}
                  day={t.day}
                  total={total}
                  shown={shown}
                />
              </Fragment>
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
      </View>
      {onSelectDay &&
        ticks
          .filter((t) => t.state !== 'future')
          .map((t) => (
            <View
              key={`p${t.day}`}
              pointerEvents="box-none"
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ rotate: `${((t.day - 1) / total) * 360}deg` }], alignItems: 'center' },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: t.day === selectedDay }}
                accessibilityLabel={dayLabel ? dayLabel(t.day) : `Day ${t.day}`}
                hitSlop={{ left: 4, right: 4 }}
                onPress={() => onSelectDay(t.day)}
                style={styles.hit}
              />
            </View>
          ))}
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
    hit: { width: 14, height: 44, marginTop: 12 },
    center: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 44 },
  })
);
