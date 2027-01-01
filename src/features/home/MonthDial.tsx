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
import Svg, { Circle, Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { dayAtPoint, daysInMonthOf, dialDays } from './dialDays';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';

const VIEW = 330;
const CENTER = VIEW / 2;
/** The ring: where its middle line (and every bead) runs, how wide it is, and where the day numbers stand around it. */
const RADIUS = 133;
const BAND = 28;
const NUMBER_AT = RADIUS + BAND / 2 + 11;
const ROUND = 2 * Math.PI * RADIUS;
export const MONTH_DIAL_SIZE = 200;
const MIN_BALANCE_DIAL_SIZE = 280;
const MAX_BALANCE_DIAL_SIZE = 300;
/** The least today's bead shows at, whatever it has spent so far. */
const TODAY_MIN = 6;
/** How much the picked day's bead swells, and how much of that the days on either side of it do. */
const SWELL = 3;
const SWELL_NEAR = [1, 0.4, 0.15];
/** The white rim around today's bead and the picked one. */
const RIM = 2.6;
/** The open bead of a day with a bill due; on a day with a bead of its own it goes around that one. */
const BILL_R = 4.8;
const BILL_GAP = 3.4;
const BILL_LINE = 1.7;
/** The days named around the ring, about a week apart. */
const NAMED_DAYS = [1, 8, 16, 24];
/** A ring smaller than this (large text moves the balance out of it) has no room for readable day numbers. */
const NAMED_FROM_SIZE = 240;
/** The day numbers' size on the phone, whatever size the ring is drawn at. */
const NUMBER_SIZE = 11;
/** While the ring draws in, how many days' worth of the sweep one bead takes to reach its full size. */
const FADE_DAYS = 8;
/** How much the ring grows while a finger is reading days off it. */
const HELD_SCALE = 1.05;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** One slow ring leaving today's dot. */
const PULSE_MS = 2800;

/** The one thing on the ring that keeps moving, out to the ring's own edge. Not drawn with reduced motion. */
function TodayPulse({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  const out = useSharedValue(0);
  const reach = Math.max(2, BAND / 2 - r - 1);
  useEffect(() => {
    out.set(withRepeat(withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.quad) }), -1));
  }, [out]);
  const ring = useAnimatedProps(() => ({
    r: r + out.get() * reach,
    strokeOpacity: 0.9 * (1 - out.get()),
  }));
  return <AnimatedCircle cx={cx} cy={cy} animatedProps={ring} stroke={color} strokeWidth={1.4} fill="none" />;
}

/** The ring itself, white like the tiles: what is left of it uncovered is the days to come. */
function EmptyRing() {
  return (
    <Circle cx={CENTER} cy={CENTER} r={RADIUS} stroke={theme.colors.surface} strokeWidth={BAND} fill="none" />
  );
}

/** The ring while Home loads: the sky and its beads fill it once the figures are in. */
export function MonthDialSkeleton({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
      <EmptyRing />
    </Svg>
  );
}

/** How many days' worth of the ring are drawn, while it draws in. */
function daysDrawn(shown: number, total: number): number {
  'worklet';
  return shown * (total + FADE_DAYS);
}

/**
 * The days gone by: the logo's open sky ring, from the 1st to today with a round end, or closed for a whole month. It
 * draws in just under the beads. Its first half comes up from a paler sky, so the month gathers towards today.
 */
function GoneArc({ days, total, shown }: { days: number; total: number; shown: SharedValue<number> }) {
  // To the middle of today's bead. A dash of no length at all is not drawn everywhere, so the 1st still gets its dot.
  const length = Math.max(0.01, ((days >= total ? total : days - 1) / total) * ROUND);
  const open = days < total;
  // Half a turn at the most: along it, further on is always further across, as a straight gradient needs.
  const pale = Math.min(length, ROUND / 2);
  const paleEnd = CENTER + RADIUS * Math.cos((pale / ROUND) * 2 * Math.PI);
  return (
    <>
      <Defs>
        {/* In the arc's own frame, which is turned a quarter back: there the 1st is at the right. */}
        <LinearGradient
          id="gone"
          gradientUnits="userSpaceOnUse"
          x1={CENTER + RADIUS}
          y1={0}
          x2={Math.min(paleEnd, CENTER + RADIUS - 1)}
          y2={0}
        >
          <Stop offset="0" stopColor={homeInk.ringStart} />
          <Stop offset="1" stopColor={theme.colors.picked} />
        </LinearGradient>
      </Defs>
      <Arc length={length} total={total} shown={shown} stroke={theme.colors.picked} from={open ? pale : 0} />
      {open && <Arc length={pale} total={total} shown={shown} stroke="url(#gone)" />}
    </>
  );
}

/** One part of the ring's sky, drawn on from `from` to `length` as the days come in. */
function Arc({
  from = 0,
  length,
  total,
  shown,
  stroke,
}: {
  from?: number;
  length: number;
  total: number;
  shown: SharedValue<number>;
  stroke: string;
}) {
  const own = Math.max(0.01, length - from);
  const drawn = useAnimatedProps(() => {
    const on = (daysDrawn(shown.get(), total) / total) * ROUND - from;
    return { strokeDashoffset: own - Math.min(own, Math.max(0, on)), strokeOpacity: on >= 0 ? 1 : 0 };
  });
  return (
    <AnimatedCircle
      cx={CENTER}
      cy={CENTER}
      r={RADIUS}
      animatedProps={drawn}
      stroke={stroke}
      strokeWidth={BAND}
      strokeLinecap="round"
      strokeDasharray={[own, 2 * ROUND]}
      fill="none"
      transform={`rotate(${-90 + (from / ROUND) * 360} ${CENTER} ${CENTER})`}
    />
  );
}

/** The ring around the balance takes the page's own column, up to a size that leaves it room to breathe. */
export function useBalanceDialSize() {
  return Math.min(
    MAX_BALANCE_DIAL_SIZE,
    Math.max(MIN_BALANCE_DIAL_SIZE, useContentWidth() - 2 * SCREEN.gutter)
  );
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

/** One day's bead. */
function Bead({
  cx,
  cy,
  radius,
  swell,
  rimmed = false,
  glide = false,
  still,
  color,
  day,
  total,
  shown,
}: {
  cx: number;
  cy: number;
  radius: number;
  /** 0 to 1: the picked day swells, and the days beside it a little. */
  swell: number;
  /** Today's bead always wears the white rim; any other gets it while it is the picked one. */
  rimmed?: boolean;
  /** Today's bead: a change in its size is shown growing. */
  glide?: boolean;
  /** Reduced motion: everything changes at once. */
  still: boolean;
  color: string;
  day: number;
  total: number;
  /** 0 to 1 as the ring draws in, clockwise from the 1st. */
  shown: SharedValue<number>;
}) {
  const up = useSharedValue(swell);
  const size = useSharedValue(radius);
  useLayoutEffect(() => {
    up.set(still ? swell : withTiming(swell, timing(DURATIONS.lift)));
  }, [swell, still, up]);
  useLayoutEffect(() => {
    size.set(still || !glide ? radius : withTiming(radius, timing(DURATIONS.spendGlide)));
  }, [radius, glide, still, size]);
  const drawn = useAnimatedProps(() => {
    const here = Math.min(1, Math.max(0, (daysDrawn(shown.get(), total) - (day - 1)) / FADE_DAYS));
    // The neighbours' share of the swell is under a half, so the rim is the picked day's alone.
    const rim = RIM * here * (rimmed ? 1 : Math.max(0, up.get() * 2 - 1));
    return {
      // Half of a stroke lies inside its edge: pushed out by that much, the rim goes around the bead, not over it.
      r: size.get() * here + up.get() * SWELL + rim / 2,
      strokeWidth: rim,
      fillOpacity: here,
    };
  });
  return <AnimatedCircle cx={cx} cy={cy} animatedProps={drawn} fill={color} stroke={homeInk.rim} />;
}

/** Where a day sits on the ring: the 1st at the top, then clockwise. */
function dayAngle(day: number, total: number): number {
  return -Math.PI / 2 + ((day - 1) / total) * 2 * Math.PI;
}

/** How many days lie between two days of the ring, the shorter way round. */
function daysApart(a: number, b: number, total: number): number {
  const apart = Math.abs(a - b);
  return Math.min(apart, total - apart);
}

/** The drawing alone. Memoised: a tap elsewhere on the month card must not draw every bead again. */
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
  const bills = new Set(billDays);
  const todayDay = currentMonth ? Number(today.slice(8, 10)) : null;
  const total = daysInMonthOf(today);
  const days = dialDays(daily, today).map((d) => {
    const angle = dayAngle(d.day, total);
    const isToday = d.day === todayDay;
    return {
      ...d,
      isToday,
      bill: bills.has(d.day),
      radius: isToday ? Math.max(TODAY_MIN, d.radius) : d.radius,
      x: CENTER + Math.cos(angle) * RADIUS,
      y: CENTER + Math.sin(angle) * RADIUS,
    };
  });
  const todayAt = days.find((d) => d.isToday);
  const numberSize = (NUMBER_SIZE * VIEW) / size;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${progressLabel}. Bigger dots show higher daily spending.${bills.size ? ' Open dots mark bills due.' : ''}`}
    >
      <EmptyRing />
      <GoneArc days={todayDay ?? total} total={total} shown={shown} />
      {todayAt && !reduceMotion && (
        <TodayPulse cx={todayAt.x} cy={todayAt.y} r={todayAt.radius + RIM} color={ink.rim} />
      )}
      {days.map((d) => {
        // A day to come with a bill due is its open bead alone.
        if (d.bill && d.state === 'future') return null;
        const picked = d.day === selectedDay;
        return (
          <Bead
            key={d.day}
            cx={d.x}
            cy={d.y}
            radius={d.radius}
            swell={selectedDay == null ? 0 : (SWELL_NEAR[daysApart(d.day, selectedDay, total)] ?? 0)}
            rimmed={d.isToday}
            glide={d.isToday}
            still={reduceMotion}
            day={d.day}
            total={total}
            shown={shown}
            color={
              picked
                ? theme.colors.onPicked
                : d.isToday
                  ? theme.colors.coral
                  : d.state === 'future'
                    ? ink.rest
                    : ink.tick
            }
          />
        );
      })}
      {days
        .filter((d) => d.bill)
        .map((d) => (
          <Circle
            key={`b${d.day}`}
            cx={d.x}
            cy={d.y}
            r={d.state === 'future' ? BILL_R : d.radius + BILL_GAP}
            fill="none"
            // On the sky part of the ring it is drawn as that part's beads are.
            stroke={d.state === 'future' ? ink.bill : ink.tick}
            strokeWidth={BILL_LINE}
          />
        ))}
      {/* Today’s own number is in the line above the ring, so its bead stands there alone. */}
      {(size >= NAMED_FROM_SIZE ? NAMED_DAYS : [])
        .filter((day) => day !== todayDay)
        .map((day) => (
          <SvgText
            key={`n${day}`}
            x={CENTER + Math.cos(dayAngle(day, total)) * NUMBER_AT}
            y={CENTER + Math.sin(dayAngle(day, total)) * NUMBER_AT + numberSize * 0.36}
            fontFamily={theme.font.body}
            fontSize={numberSize}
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
 * The month drawn as the app's logo: a white ring that fills with sky from the 1st, at the top, clockwise to today, where
 * the coral dot sits in its round end. Every day is a bead on it (tap one to read it), bigger the more that day spent;
 * days still to come are small and faint, and an open bead marks each day a bill falls due. The 1st, 8th, 16th and 24th
 * are named. At larger text sizes the balance moves out of the ring.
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
  /** The day picked on the ring: its bead is dark, swells and wears a white rim, and the figure in the middle speaks for it. */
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
    hit: { width: 20, height: 44, marginTop: 4 },
    center: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 54 },
  })
);
