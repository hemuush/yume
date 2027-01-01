import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, PanResponder } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { themedStyles } from '@/theme/themedStyles';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { dayAtPoint, daysInMonthOf, dialTicks } from './dialTicks';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';

const VIEW = 330;
const CENTER = VIEW / 2;
const RADIUS = 140;
export const MONTH_DIAL_SIZE = 200;
const MIN_BALANCE_DIAL_SIZE = 280;
/** How far the picked day's tick stands out of the ring. */
const LIFT = 5;
/** Outside the rim: today's dot and the bill dots, then the day numbers. */
const DOT_AT = RADIUS + 9;
const NUMBER_AT = RADIUS + 18;
/** The days named around the ring, about a week apart. */
const NAMED_DAYS = [1, 8, 16, 24];
/** A ring smaller than this (large text moves the balance out of it) has no room for readable day numbers. */
const NAMED_FROM_SIZE = 240;
/** While the ring draws in, how many days' worth of the sweep one tick takes to reach full strength. */
const FADE_DAYS = 8;
/** How much the ring grows while a finger is reading days off it. */
const HELD_SCALE = 1.05;

const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** One slow ring leaving today's dot. */
const PULSE_MS = 2800;

/** The one thing on the ring that keeps moving. Still, and not drawn, with reduced motion. */
function TodayPulse({ cx, cy, color }: { cx: number; cy: number; color: string }) {
  const out = useSharedValue(0);
  useEffect(() => {
    out.set(withRepeat(withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.quad) }), -1));
  }, [out]);
  const ring = useAnimatedProps(() => ({ r: 4 + out.get() * 6, strokeOpacity: 0.45 * (1 - out.get()) }));
  return <AnimatedCircle cx={cx} cy={cy} animatedProps={ring} stroke={color} strokeWidth={1} fill="none" />;
}

/** The ring around the balance is as wide as the page's own column, up to the size it is drawn at. */
export function useBalanceDialSize() {
  return Math.min(VIEW, Math.max(MIN_BALANCE_DIAL_SIZE, useContentWidth() - 2 * SCREEN.gutter));
}

/** The figures' column beside the ring, and the smallest ring that still names its days and holds the balance. */
export const SIDE_COLUMN = 104;
const SIDE_GAP = 8;
const MAX_SIDE_DIAL = 280;

/** The ring's size with the figures in a column to its left, or null where the page has no room for both. */
export function useSideDialSize(): number | null {
  const size = useContentWidth() - 2 * SCREEN.gutter - SIDE_COLUMN - SIDE_GAP;
  return size >= NAMED_FROM_SIZE ? Math.min(MAX_SIDE_DIAL, size) : null;
}

/** One day's line, from the rim inwards. */
function Tick({
  angle,
  length,
  lifted,
  glide = false,
  still,
  color,
  width,
  day,
  total,
  shown,
}: {
  angle: number;
  length: number;
  /** The picked day stands out of the ring. */
  lifted: boolean;
  /** Today's tick: a change in its length is shown growing. */
  glide?: boolean;
  /** Reduced motion: everything changes at once. */
  still: boolean;
  color: string;
  width: number;
  day: number;
  total: number;
  /** 0 to 1 as the ring draws in, clockwise from the 1st. */
  shown: SharedValue<number>;
}) {
  const up = useSharedValue(lifted ? 1 : 0);
  const reach = useSharedValue(length);
  useLayoutEffect(() => {
    up.set(still ? Number(lifted) : withTiming(Number(lifted), timing(DURATIONS.lift)));
  }, [lifted, still, up]);
  useLayoutEffect(() => {
    reach.set(still || !glide ? length : withTiming(length, timing(DURATIONS.spendGlide)));
  }, [length, glide, still, reach]);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const drawn = useAnimatedProps(() => {
    const out = up.get() * LIFT;
    const x2 = CENTER + cos * (RADIUS + out);
    const y2 = CENTER + sin * (RADIUS + out);
    const line = reach.get() + out;
    return {
      x1: x2 - cos * line,
      y1: y2 - sin * line,
      x2,
      y2,
      strokeOpacity: Math.min(1, Math.max(0, (shown.get() * (total + FADE_DAYS) - (day - 1)) / FADE_DAYS)),
    };
  });
  return <AnimatedLine animatedProps={drawn} stroke={color} strokeWidth={width} strokeLinecap="round" />;
}

/** Where a day sits on the ring: the 1st at the top, then clockwise. */
function dayAngle(day: number, total: number): number {
  return -Math.PI / 2 + ((day - 1) / total) * 2 * Math.PI;
}

/** The drawing alone. Memoised: a tap elsewhere on the month card must not draw sixty lines again. */
const DialRing = memo(function DialRing({
  daily,
  today,
  billDays,
  currentMonth,
  progressLabel,
  selectedDay,
  size,
}: {
  daily: { date: string; totalMinor: number }[];
  today: string;
  billDays?: number[];
  currentMonth: boolean;
  progressLabel: string;
  selectedDay: number | null;
  size: number;
}) {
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
  const total = ticks.length;
  const bills = new Set(billDays);
  const todayDay = currentMonth ? Number(today.slice(8, 10)) : null;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${progressLabel}. Longer ticks show higher daily spending.${bills.size ? ' Dots mark bills due.' : ''}`}
    >
      {ticks.map((t) => {
        const isToday = currentMonth && t.state === 'today';
        const picked = t.day === selectedDay;
        const line = {
          angle: dayAngle(t.day, total),
          length: t.length,
          lifted: picked,
          glide: isToday,
          still: reduceMotion,
          width: picked ? 3.4 : isToday ? 2.5 : 1.6,
          day: t.day,
          total,
          shown,
        };
        return (
          <Tick
            key={t.day}
            {...line}
            color={isToday && !picked ? ink.today : t.state === 'future' ? ink.rest : ink.text}
          />
        );
      })}
      {ticks
        .filter((t) => bills.has(t.day))
        .map((t) => {
          const angle = dayAngle(t.day, total);
          return (
            <Circle
              key={`b${t.day}`}
              // Today already has its own dot there, so a bill due today sits just outside it.
              cx={CENTER + Math.cos(angle) * (t.day === todayDay ? NUMBER_AT : DOT_AT)}
              cy={CENTER + Math.sin(angle) * (t.day === todayDay ? NUMBER_AT : DOT_AT)}
              r={2.5}
              fill={theme.colors.dueInk}
            />
          );
        })}
      {todayDay != null && !reduceMotion && (
        <TodayPulse
          cx={CENTER + Math.cos(dayAngle(todayDay, total)) * DOT_AT}
          cy={CENTER + Math.sin(dayAngle(todayDay, total)) * DOT_AT}
          color={ink.today}
        />
      )}
      {todayDay != null && (
        <Circle
          cx={CENTER + Math.cos(dayAngle(todayDay, total)) * DOT_AT}
          cy={CENTER + Math.sin(dayAngle(todayDay, total)) * DOT_AT}
          r={4}
          fill={ink.today}
        />
      )}
      {/* Today’s own number is in the line above the ring, so its dot stands there alone. */}
      {(size >= NAMED_FROM_SIZE ? NAMED_DAYS : [])
        .filter((day) => day !== todayDay)
        .map((day) => (
          <SvgText
            key={`n${day}`}
            x={CENTER + Math.cos(dayAngle(day, total)) * NUMBER_AT}
            y={CENTER + Math.sin(dayAngle(day, total)) * NUMBER_AT + 4}
            fontFamily={theme.font.body}
            fontSize={11}
            fill={ink.secondary}
            textAnchor="middle"
          >
            {day}
          </SvgText>
        ))}
    </Svg>
  );
});

/**
 * The month as a ring of ticks (tap a day to read it), one per day starting at the top and running clockwise. A tick's
 * length is what was spent that day; today's is coral with a dot outside it, days still to come are short and faint, and
 * a small amber dot marks each day a bill falls due. The 1st, 8th, 16th and 24th are named. At larger text sizes the balance moves out of the ring.
 */
export function MonthDial({
  daily,
  today,
  billDays,
  currentMonth,
  progressLabel,
  balance,
  balanceDialSize,
  selectedDay = null,
  onSelectDay,
  onScrubStart,
  onScrub,
  onScrubEnd,
}: {
  daily: { date: string; totalMinor: number }[];
  /** The day the ring counts up to: today, or the month's last day for a past month. */
  today: string;
  /** Day numbers (1–31) with a bill due this month. */
  billDays?: number[];
  currentMonth: boolean;
  progressLabel: string;
  balance?: React.ReactNode;
  /** The ring's size when it shares its line with the figures; left out, it takes the page's column. */
  balanceDialSize?: number;
  /** The day picked on the ring; its tick is drawn dark and the figure in the middle speaks for it. */
  selectedDay?: number | null;
  /** Tapping a day (a day already spent, not one to come) picks it, tapping it again clears it. */
  onSelectDay?: (day: number) => void;
  /** A finger has rested on a day: the ring now reads whichever day the finger is over, until it lifts. */
  onScrubStart?: (day: number) => void;
  onScrub?: (day: number) => void;
  onScrubEnd?: () => void;
}) {
  const reduceMotion = useReduceMotion();
  const balanceSize = useBalanceDialSize();
  const size = balance ? (balanceDialSize ?? balanceSize) : MONTH_DIAL_SIZE;
  const total = daysInMonthOf(today);
  const daysSoFar = Number(today.slice(8, 10));
  // Holding a day. Until then a swipe over the ring scrolls Home or turns the month as anywhere else on the card.
  const scale = useSharedValue(1);
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const ringRef = useRef<React.ComponentRef<typeof View>>(null);
  const hold = useRef<{ day: number; x: number; y: number } | null>(null);
  const latest = useRef({ size, total, daysSoFar, onScrub, onScrubEnd, reduceMotion });
  useLayoutEffect(() => {
    latest.current = { size, total, daysSoFar, onScrub, onScrubEnd, reduceMotion };
  });
  const startHold = (day: number) => {
    if (!onScrubStart) return;
    const held = { day, x: NaN, y: NaN };
    hold.current = held;
    ringRef.current?.measure((_x, _y, width, height, pageX, pageY) => {
      held.x = pageX + width / 2;
      held.y = pageY + height / 2;
    });
    scale.set(reduceMotion ? 1 : withTiming(HELD_SCALE, timing(DURATIONS.standard)));
    onScrubStart(day);
  };
  const endHold = () => {
    if (!hold.current) return;
    hold.current = null;
    scale.set(latest.current.reduceMotion ? 1 : withTiming(1, timing(DURATIONS.standard)));
    latest.current.onScrubEnd?.();
  };
  const endRef = useRef(endHold);
  useLayoutEffect(() => {
    endRef.current = endHold;
  });
  // Leaving the screen mid-hold must still give Home its scrolling back.
  useEffect(() => () => endRef.current(), []);
  // eslint-disable-next-line react-hooks/refs -- the refs are only read inside gesture callbacks
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => hold.current != null,
      onPanResponderMove: (_, g) => {
        const held = hold.current;
        if (!held) return;
        const now = latest.current;
        const day = dayAtPoint(g.moveX - held.x, g.moveY - held.y, now.size, now.total, now.daysSoFar);
        if (day == null || day === held.day) return;
        held.day = day;
        now.onScrub?.(day);
      },
      onPanResponderTerminationRequest: () => false,
    })
  );
  return (
    <Animated.View
      ref={ringRef}
      collapsable={false}
      style={[styles.dial, { width: size, height: size }, grow]}
      {...pan.panHandlers}
      onTouchEnd={() => endRef.current()}
      onTouchCancel={() => endRef.current()}
    >
      <DialRing
        daily={daily}
        today={today}
        billDays={billDays}
        currentMonth={currentMonth}
        progressLabel={progressLabel}
        selectedDay={selectedDay}
        size={size}
      />
      {onSelectDay &&
        Array.from({ length: daysSoFar }, (_, i) => i + 1).map((day) => (
          <View
            key={day}
            pointerEvents="box-none"
            // Up to 31 thin targets: a screen reader picks a day from the card's "Choose day" list instead.
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ rotate: `${((day - 1) / total) * 360}deg` }], alignItems: 'center' },
            ]}
          >
            <Pressable
              hitSlop={{ left: 4, right: 4 }}
              onPress={() => onSelectDay(day)}
              // eslint-disable-next-line react-hooks/refs -- startHold runs on a long press, not while drawing
              onLongPress={onScrubStart && (() => startHold(day))}
              delayLongPress={DURATIONS.holdToRead}
              style={styles.hit}
            />
          </View>
        ))}
      {balance && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.center]}>
          {balance}
        </View>
      )}
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dial: { alignSelf: 'center' },
    hit: { width: 20, height: 44, marginTop: 12 },
    center: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 54 },
  })
);
