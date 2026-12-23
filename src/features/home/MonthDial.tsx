import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { PanResponder, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { themedStyles } from '@/theme/themedStyles';
import { daysInMonthOf, dayUnder, dialMarks, dialTicks, MARKS, ringOf, type DialMarks } from './dialTicks';
import { homeInk } from './homeInk';
import { openingPart, OPENING_MS, pop, useOpening } from './homeOpening';
import { homeTones, mixHex } from './homeTones';

/** The ring at larger text sizes, where the balance stands above it. */
export const MONTH_DIAL_SIZE = 132;

/** How long the ring takes from one month, or one amount, to the next. */
const GLIDE_MS = 560;
/** A finger held this long on the ring picks days as it moves; a quicker one scrolls or turns the month. */
const HOLD_MS = 170;
const SLOP = 8;

const ArcCircle = Animated.createAnimatedComponent(Circle);

interface Motion {
  clock: SharedValue<number>;
  from: SharedValue<DialMarks>;
  to: SharedValue<DialMarks>;
  /** How far the ring is from the old marks to the new, 0 to 1. */
  t: SharedValue<number>;
  /** The day under the finger, and how much it stands out (0 when no day is picked). */
  picked: SharedValue<number>;
  stand: SharedValue<number>;
}

/**
 * The month as a ring of marks, one per day, from the top and clockwise. A mark is as long as that day's spending and
 * darker the heavier the day; today is coral, days to come are dots, the line outside is how much of the month has
 * gone, and a dot on it is a day with a bill due. Tap a day to read it, or hold and slide a finger round the ring. The marks
 * grow in as Home opens, and glide when the month or an amount changes. At larger text sizes the balance stands
 * outside the ring.
 */
export function MonthDial({
  daily,
  today,
  billDays = [],
  currentMonth,
  progressLabel,
  balance,
  size = MONTH_DIAL_SIZE,
  selectedDay = null,
  onSelectDay,
  onSlideToDay,
  dayLabel,
  added = 0,
}: {
  daily: { date: string; totalMinor: number }[];
  /** The day the ring counts up to: today, or the month's last day for a past month. */
  today: string;
  /** Day numbers (1–31) with a bill due this month. */
  billDays?: number[];
  currentMonth: boolean;
  progressLabel: string;
  balance?: React.ReactNode;
  /** The ring's side, in dp. */
  size?: number;
  /** The day picked on the ring; its mark is drawn dark and the figure in the middle speaks for it. */
  selectedDay?: number | null;
  /** Tapping a day (a day already spent, not one to come) picks it, tapping it again clears it. */
  onSelectDay?: (day: number) => void;
  /** A finger sliding round the ring is over this day now. */
  onSlideToDay?: (day: number) => void;
  /** What a screen reader says for a day ("Wed 9 Dec, ₹1,200 spent"). */
  dayLabel?: (day: number) => string;
  /** Goes up by one when an entry has just reached today's mark, which answers with a ripple. */
  added?: number;
}) {
  const reduce = useReduceMotion();
  const clock = useOpening();
  const ring = ringOf(size);
  const ticks = useMemo(() => dialTicks(daily, today), [daily, today]);
  const marks = useMemo(() => dialMarks(ticks, size, currentMonth), [ticks, size, currentMonth]);
  const total = daysInMonthOf(today);
  const todayDay = Number(today.slice(8, 10));
  const bills = new Set(billDays);

  const from = useSharedValue(marks);
  const to = useSharedValue(marks);
  const t = useSharedValue(1);
  const picked = useSharedValue(selectedDay ?? 0);
  const stand = useSharedValue(selectedDay == null ? 0 : 1);
  const motion = useMemo(() => ({ clock, from, to, t, picked, stand }), [clock, from, to, t, picked, stand]);

  const drawn = useRef(marks);
  useLayoutEffect(() => {
    if (drawn.current === marks) return;
    // From where the marks stand now, so a second change on the way does not jump.
    const at = t.get();
    from.set(blend(from.get(), to.get(), at));
    to.set(marks);
    drawn.current = marks;
    t.set(reduce ? 1 : 0);
    if (!reduce) t.set(withTiming(1, timing(GLIDE_MS)));
  }, [marks, reduce, from, to, t]);
  useEffect(() => {
    if (selectedDay != null) {
      // From one day to its neighbour the swell travels; further, or from no day, it starts at the day.
      const near = stand.get() > 0 && Math.abs(picked.get() - selectedDay) < 5;
      picked.set(near && !reduce ? withTiming(selectedDay, timing(DURATIONS.quick)) : selectedDay);
    }
    const next = selectedDay == null ? 0 : 1;
    stand.set(reduce ? next : withTiming(next, timing(DURATIONS.standard)));
  }, [selectedDay, reduce, picked, stand]);
  useEffect(() => () => [t, picked, stand].forEach((value) => cancelAnimation(value)), [t, picked, stand]);

  const [slideRef, slide] = useSlide({ size, lastDay: todayDay, total, onSlideToDay });

  return (
    <View
      ref={slideRef}
      style={[styles.dial, { width: size, height: size }]}
      onTouchStart={slide.onTouchStart}
      onTouchMove={slide.onTouchMove}
      onTouchEnd={slide.onTouchEnd}
      onTouchCancel={slide.onTouchEnd}
      {...slide.panHandlers}
    >
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${progressLabel}. Longer marks show higher daily spending.${bills.size ? ' Dots mark bills due.' : ''}`}
      >
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={(ring.bandOuter + ring.bandInner) / 2}
            fill="none"
            stroke={homeTones.band}
            strokeWidth={ring.bandOuter - ring.bandInner}
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={ring.line}
            fill="none"
            stroke={homeTones.left}
            strokeWidth={2.4}
          />
          <GoneArc size={size} radius={ring.line} motion={motion} />
        </Svg>
        {currentMonth && <Ripple size={size} day={todayDay} total={total} added={added} clock={clock} />}
        {Array.from({ length: MARKS }, (_, i) => {
          const tick = ticks[i];
          const color = !tick
            ? homeTones.ahead
            : tick.day === selectedDay
              ? homeInk.text
              : currentMonth && tick.state === 'today'
                ? homeInk.dot
                : tick.state === 'future'
                  ? homeTones.ahead
                  : mixHex(homeTones.markLow, homeTones.markHigh, Math.pow(tick.share, 0.75));
          return <Mark key={i} index={i} size={size} motion={motion} color={color} />;
        })}
        <BillDots
          days={ticks.filter((tick) => bills.has(tick.day)).map((tick) => tick.day)}
          total={total}
          size={size}
          clock={clock}
        />
      </View>
      {onSelectDay &&
        ticks
          .filter((tick) => tick.state !== 'future')
          .map((tick) => (
            <View
              key={`p${tick.day}`}
              pointerEvents="box-none"
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ rotate: `${((tick.day - 1) / total) * 360}deg` }], alignItems: 'center' },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: tick.day === selectedDay }}
                accessibilityLabel={dayLabel ? dayLabel(tick.day) : `Day ${tick.day}`}
                hitSlop={{ left: 4, right: 4 }}
                onPress={() => {
                  // The end of a slide is not a tap: the day under the finger is already picked.
                  if (!slide.sliding()) onSelectDay(tick.day);
                }}
                style={styles.hit}
              />
            </View>
          ))}
      {balance && (
        <View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, styles.center, { paddingHorizontal: size / 2 - ring.well }]}
        >
          {balance}
        </View>
      )}
    </View>
  );
}

function blend(a: DialMarks, b: DialMarks, t: number): DialMarks {
  const mix = (x: number[], y: number[]) => x.map((v, i) => v + (y[i] - v) * t);
  return {
    height: mix(a.height, b.height),
    width: mix(a.width, b.width),
    out: mix(a.out, b.out),
    angle: mix(a.angle, b.angle),
    on: mix(a.on, b.on),
    ahead: b.ahead,
    gone: a.gone + (b.gone - a.gone) * t,
  };
}

/** One day's mark. It is moved and sized on the UI thread, so the ring never waits for JavaScript. */
const Mark = memo(function Mark({
  index: i,
  size,
  motion,
  color,
}: {
  index: number;
  size: number;
  motion: Motion;
  color: string;
}) {
  const scale = ringOf(size).scale;
  const style = useAnimatedStyle(() => {
    const { clock, from, to, t, picked, stand } = motion;
    const a = from.value;
    const b = to.value;
    const k = t.value;
    const at = (x: number[], y: number[]) => x[i] + (y[i] - x[i]) * k;
    const grown =
      clock.value >= OPENING_MS
        ? 1
        : Math.max(0, pop(Math.min(1, Math.max(0, (clock.value - 300 - i * 24) / 430))));
    const away = Math.abs(i + 1 - picked.value);
    // The picked day stands out, and the days beside it swell a little with it.
    const near = stand.value * (away < 3 ? 0.5 + 0.5 * Math.cos((Math.PI * away) / 3) : 0);
    const swell = b.ahead[i] ? 0 : near;
    const height = (at(a.height, b.height) + 8 * scale * swell) * grown;
    const width = at(a.width, b.width) + 1.6 * scale * swell;
    return {
      height,
      width,
      left: (size - width) / 2,
      top: (size - height) / 2,
      opacity: grown <= 0 ? 0 : at(a.on, b.on) * (1 - 0.62 * stand.value * (1 - near)),
      transform: [{ rotate: `${at(a.angle, b.angle)}rad` }, { translateY: height / 2 - at(a.out, b.out) }],
    };
  });
  return <Animated.View style={[styles.mark, { backgroundColor: color }, style]} />;
});

/** The part of the month that has gone, drawn on the line round the ring. */
function GoneArc({ size, radius, motion }: { size: number; radius: number; motion: Motion }) {
  const round = 2 * Math.PI * radius;
  const props = useAnimatedProps(() => {
    const { clock, from, to, t } = motion;
    const gone = from.value.gone + (to.value.gone - from.value.gone) * t.value;
    return { strokeDashoffset: round * (1 - gone * openingPart(clock.value, 240, 1000)) };
  });
  return (
    <ArcCircle
      animatedProps={props}
      cx={size / 2}
      cy={size / 2}
      r={radius}
      fill="none"
      stroke={homeTones.gone}
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeDasharray={`${round} ${round}`}
      rotation={-90}
      origin={`${size / 2}, ${size / 2}`}
    />
  );
}

function BillDots({
  days,
  total,
  size,
  clock,
}: {
  days: number[];
  total: number;
  size: number;
  clock: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({ opacity: openingPart(clock.value, 1000, 350) }));
  const { line } = ringOf(size);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {days.map((day) => {
        const angle = -Math.PI / 2 + ((day - 1) / total) * 2 * Math.PI;
        return (
          <View
            key={day}
            style={[
              styles.bill,
              {
                left: size / 2 + Math.cos(angle) * line - 5,
                top: size / 2 + Math.sin(angle) * line - 5,
                backgroundColor: homeTones.billDot,
                borderColor: homeTones.panel[1],
              },
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

/** Two soft rings from today's mark: once as Home opens, and when an entry reaches it. */
function Ripple({
  size,
  day,
  total,
  added,
  clock,
}: {
  size: number;
  day: number;
  total: number;
  added: number;
  clock: SharedValue<number>;
}) {
  const reduce = useReduceMotion();
  const wave = useSharedValue(0);
  const seen = useRef(added);
  useEffect(() => {
    const opening = clock.get() < OPENING_MS / 2;
    if (reduce || (!opening && seen.current === added)) return;
    seen.current = added;
    const twice = withRepeat(withTiming(1, { duration: 950, easing: Easing.linear }), 2, false);
    wave.set(0);
    wave.set(opening ? withDelay(1150, twice) : twice);
    return () => {
      cancelAnimation(wave);
      wave.set(0);
    };
  }, [added, reduce, clock, wave]);
  const style = useAnimatedStyle(() => ({
    opacity: wave.value <= 0 || wave.value >= 1 ? 0 : (1 - wave.value) * 0.5,
    transform: [{ scale: 0.3 + 0.7 * wave.value }],
  }));
  const { radius } = ringOf(size);
  const angle = -Math.PI / 2 + ((day - 1) / total) * 2 * Math.PI;
  return (
    <Animated.View
      style={[
        styles.ripple,
        {
          left: size / 2 + Math.cos(angle) * (radius - 6) - 21,
          top: size / 2 + Math.sin(angle) * (radius - 6) - 21,
          backgroundColor: homeInk.dot,
        },
        style,
      ]}
    />
  );
}

/**
 * Sliding a finger round the ring. It starts only after the finger has rested on the ring for a moment, so a quick
 * drag that begins there still scrolls Home or turns the month.
 */
function useSlide({
  size,
  lastDay,
  total,
  onSlideToDay,
}: {
  size: number;
  lastDay: number;
  total: number;
  onSlideToDay?: (day: number) => void;
}) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const live = useRef({ size, lastDay, total, onSlideToDay });
  useLayoutEffect(() => {
    live.current = { size, lastDay, total, onSlideToDay };
  });
  // eslint-disable-next-line react-hooks/refs -- the refs are only read inside touch handlers, see useSwipeStep
  const [handlers] = useState(() => {
    let origin = { x: 0, y: 0 };
    let start = { x: 0, y: 0 };
    let on = false;
    let day = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const move = (x: number, y: number) => {
      const now = live.current;
      const next = dayUnder(x - origin.x - now.size / 2, y - origin.y - now.size / 2, now.total);
      if (next === day || next > now.lastDay) return;
      day = next;
      now.onSlideToDay?.(next);
    };
    const pan = PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => on,
      onPanResponderMove: (event) => move(event.nativeEvent.pageX, event.nativeEvent.pageY),
      onPanResponderTerminationRequest: () => false,
    });
    return {
      panHandlers: pan.panHandlers,
      sliding: () => on,
      onTouchStart: (event: GestureResponderEvent) => {
        const { pageX, pageY } = event.nativeEvent;
        stop();
        on = false;
        day = 0;
        start = { x: pageX, y: pageY };
        if (!live.current.onSlideToDay) return;
        ref.current?.measure((_x, _y, _w, _h, x, y) => {
          origin = { x, y };
        });
        timer = setTimeout(() => {
          const half = live.current.size / 2;
          const reach = Math.hypot(start.x - origin.x - half, start.y - origin.y - half);
          if (reach < half * 0.55 || reach > half + 6) return;
          on = true;
          move(start.x, start.y);
        }, HOLD_MS);
      },
      onTouchMove: (event: GestureResponderEvent) => {
        const { pageX, pageY } = event.nativeEvent;
        if (!on && Math.hypot(pageX - start.x, pageY - start.y) > SLOP) stop();
      },
      onTouchEnd: () => {
        stop();
        // After the press that ends with this touch, which asks whether it was a slide.
        setTimeout(() => {
          on = false;
        }, 0);
      },
    };
  });
  return [ref, handlers] as const;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dial: { alignSelf: 'center' },
    mark: { position: 'absolute', borderRadius: 4 },
    bill: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
    ripple: { position: 'absolute', width: 42, height: 42, borderRadius: 21 },
    hit: { width: 14, height: 44, transform: [{ translateY: 4 }] },
    center: { justifyContent: 'center', alignItems: 'center' },
  })
);
