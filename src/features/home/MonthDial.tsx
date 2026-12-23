import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { getScheme } from '@/theme/scheme';
import { themedValue } from '@/theme/themedStyles';
import { daysInMonthOf, dayUnder, dialMarks, dialTicks, MARKS, ringOf, type DialMarks } from './dialTicks';
import { layerAt, lyingBack, standing, useTilt, type Tilt } from './dialTilt';
import { homeInk } from './homeInk';
import { openingPart, OPENING_MS, pop, useOpening } from './homeOpening';

/** The ring at larger text sizes, where the balance stands above it. */
export const MONTH_DIAL_SIZE = 132;

/** How long the ring takes from one month, or one amount, to the next. */
const GLIDE_MS = 560;
/** A finger held this long on the ring picks days as it moves; a quicker one scrolls or turns the month. */
const HOLD_MS = 170;
const SLOP = 8;

/** How far each layer of the ring stands above the page, in dp: its shadow, the face, the marks and the balance. */
const DEPTH = { shadow: 0, face: 14, marks: 26, balance: 34 } as const;
/** The light that runs round the ring as Home opens: when it sets off, and for how long. */
const SWEEP_AT = 200;
const SWEEP_MS = 1000;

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
 * The month as a ring of marks, one per day, from the top and clockwise, round a white face that carries the balance. A
 * mark is as long as that day's spending; today is coral and days to come are pale stubs. Tap a day to read it, or
 * hold and slide a finger round the ring. The ring is built in layers: it leans to a finger, stands up as Home opens,
 * turns over to another month and lies back as Home scrolls. At larger text sizes the balance stands outside the ring.
 */
export function MonthDial({
  daily,
  today,
  currentMonth,
  progressLabel,
  balance,
  size = MONTH_DIAL_SIZE,
  selectedDay = null,
  onSelectDay,
  onSlideToDay,
  dayLabel,
  added = 0,
  turn,
  drag,
  scrollY,
}: {
  daily: { date: string; totalMinor: number }[];
  /** The day the ring counts up to: today, or the month's last day for a past month. */
  today: string;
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
  /** The page turn and a sideways drag, in degrees (see useHeroTurn). */
  turn?: SharedValue<number>;
  drag?: SharedValue<number>;
  /** Home's scroll offset, which lays the ring back. */
  scrollY?: SharedValue<number>;
}) {
  const reduce = useReduceMotion();
  const clock = useOpening();
  const ticks = useMemo(() => dialTicks(daily, today), [daily, today]);
  const marks = useMemo(() => dialMarks(ticks, size, currentMonth), [ticks, size, currentMonth]);
  const total = daysInMonthOf(today);
  const todayDay = Number(today.slice(8, 10));
  const still = useSharedValue(0);
  const { tilt, press, release, nod } = useTilt(turn ?? still, drag ?? still);
  const space = useMemo(
    () => ({ tilt, clock, scrollY: reduce ? undefined : scrollY }),
    [tilt, clock, scrollY, reduce]
  );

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
  // The ring nods to a day that is picked, and gives a little when an entry reaches today.
  const nodded = useRef(selectedDay);
  useEffect(() => {
    if (nodded.current === selectedDay) return;
    nodded.current = selectedDay;
    if (selectedDay != null) nod(angleOf(selectedDay, total));
  }, [selectedDay, total, nod]);
  const answered = useRef(added);
  useEffect(() => {
    if (answered.current === added) return;
    answered.current = added;
    nod(angleOf(todayDay, total), 9);
  }, [added, todayDay, total, nod]);
  useEffect(() => () => [t, picked, stand].forEach((value) => cancelAnimation(value)), [t, picked, stand]);

  const [slideRef, slide] = useSlide({
    size,
    lastDay: todayDay,
    total,
    onSlideToDay,
    onPress: press,
    onRelease: release,
  });
  const face = ringOf(size).face;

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
      <Layer space={space} depth={DEPTH.shadow}>
        <MarkShadows marks={marks} size={size} clock={clock} />
        {balance && <FaceShadow size={size} face={face} space={space} />}
      </Layer>
      {balance && (
        <Layer space={space} depth={DEPTH.face}>
          <Face size={size} face={face} space={space} />
        </Layer>
      )}
      <Layer
        space={space}
        depth={DEPTH.marks}
        accessibilityLabel={`${progressLabel}. Longer marks show higher daily spending.`}
      >
        <Sweep size={size} to={currentMonth ? todayDay / total : 1} clock={clock} />
        {Array.from({ length: MARKS }, (_, i) => {
          const tick = ticks[i];
          const color =
            !tick || tick.state === 'future'
              ? homeInk.rest
              : tick.day === selectedDay
                ? homeInk.text
                : currentMonth && tick.state === 'today'
                  ? homeInk.dot
                  : homeInk.tick;
          return <Mark key={i} index={i} size={size} motion={motion} color={color} />;
        })}
        {currentMonth && (
          <Ripple size={size} day={todayDay} total={total} stamp={added} color={homeInk.dot} atOpening />
        )}
        <Ripple size={size} day={selectedDay} total={total} stamp={selectedDay ?? 0} color={homeInk.link} />
      </Layer>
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
        <Layer
          space={space}
          depth={DEPTH.balance}
          pointerEvents="box-none"
          style={[styles.center, { paddingHorizontal: size / 2 - face + 4 }]}
        >
          {balance}
        </Layer>
      )}
    </View>
  );
}

/** The direction of a day's mark from the middle of the ring, in radians. */
function angleOf(day: number, total: number): number {
  return -Math.PI / 2 + ((day - 1) / total) * 2 * Math.PI;
}

interface Space {
  tilt: Tilt;
  clock: SharedValue<number>;
  scrollY?: SharedValue<number>;
}

/** Where the ring is in space now: every lean added up. */
function leanOf({ tilt, clock, scrollY }: Space) {
  'worklet';
  return {
    x: tilt.x.value + standing(clock.value) + (scrollY ? lyingBack(scrollY.value) : 0),
    y: tilt.y.value + tilt.turn.value + tilt.drag.value,
  };
}

function Layer({
  space,
  depth,
  style,
  accessibilityLabel,
  pointerEvents = 'none',
  children,
}: {
  space: Space;
  depth: number;
  style?: StyleProp<ViewStyle>;
  /** The marks speak as one picture; the other layers say nothing. */
  accessibilityLabel?: string;
  pointerEvents?: 'none' | 'box-none';
  children: React.ReactNode;
}) {
  const lean = useAnimatedStyle(() => {
    const { x, y } = leanOf(space);
    return { transform: layerAt(x, y, depth) };
  });
  return (
    <Animated.View
      pointerEvents={pointerEvents}
      accessible={accessibilityLabel != null}
      accessibilityRole={accessibilityLabel != null ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[StyleSheet.absoluteFill, style, lean]}
    >
      {children}
    </Animated.View>
  );
}

/** The soft shadow the marks cast on the page, which parts from them as the ring leans. */
function MarkShadows({ marks, size, clock }: { marks: DialMarks; size: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: openingPart(clock.value, 700, 500) }));
  const path = marks.height
    .map((height, i) => {
      if (!marks.on[i]) return '';
      const at = (r: number) =>
        `${(size / 2 + Math.sin(marks.angle[i]) * r).toFixed(1)} ${(size / 2 - Math.cos(marks.angle[i]) * r).toFixed(1)}`;
      return `M${at(marks.out[i] - marks.width[i] / 2)}L${at(marks.out[i] - height + marks.width[i] / 2)}`;
    })
    .join('');
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.markShadows, style]}>
      <Svg width={size} height={size}>
        {/* Three strokes, each narrower: the soft edge of a shadow without a blur. */}
        {[6.5, 4.6, 2.8].map((width) => (
          <Path
            key={width}
            d={path}
            fill="none"
            stroke={dialInk.shade}
            strokeOpacity={dialInk.shadeOpacity}
            strokeWidth={width}
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** The face's own shadow, falling away from the side the ring leans to. */
function FaceShadow({ size, face, space }: { size: number; face: number; space: Space }) {
  const style = useAnimatedStyle(() => {
    const { x, y } = leanOf(space);
    return { transform: [{ translateX: -y * 0.3 }, { translateY: x * 0.25 }] };
  });
  return (
    <Animated.View
      style={[
        styles.face,
        styles.faceShadow,
        { left: size / 2 - face, top: size / 2 - face, width: face * 2, height: face * 2 },
        style,
      ]}
    />
  );
}

/** The white face, with a light on it that slides as the ring leans. */
function Face({ size, face, space }: { size: number; face: number; space: Space }) {
  const glow = face * 1.9;
  const style = useAnimatedStyle(() => {
    const { x, y } = leanOf(space);
    return { transform: [{ translateX: y * 1.6 }, { translateY: -x * 1.6 }] };
  });
  return (
    <View
      style={[
        styles.face,
        { left: size / 2 - face, top: size / 2 - face, width: face * 2, height: face * 2 },
      ]}
    >
      <Animated.View style={[{ left: face * 0.68 - glow / 2, top: face * 0.48 - glow / 2 }, style]}>
        <Svg width={glow} height={glow}>
          <Defs>
            <RadialGradient id="dial-light" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={dialInk.light} stopOpacity={dialInk.lightOpacity} />
              <Stop offset="1" stopColor={dialInk.light} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={glow / 2} cy={glow / 2} r={glow / 2} fill="url(#dial-light)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** A light that runs once round the marks as Home opens, up to today: a short arc that fades towards its tail. */
function Sweep({ size, to, clock }: { size: number; to: number; clock: SharedValue<number> }) {
  const { radius, scale } = ringOf(size);
  const r = radius - 11 * scale;
  const style = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (clock.value - SWEEP_AT) / SWEEP_MS));
    const eased = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
    return {
      opacity: t <= 0 || t >= 1 ? 0 : Math.min(1, t * 7, (1 - t) * 5),
      transform: [{ rotate: `${-60 + (360 * to + 60) * eased}deg` }],
    };
  });
  const at = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${size / 2 + Math.cos(a) * r} ${size / 2 + Math.sin(a) * r}`;
  };
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={size} height={size}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Path
            key={i}
            d={`M${at(-75 + i * 15)}A${r} ${r} 0 0 1 ${at(-60 + i * 15)}`}
            stroke={dialInk.sweep}
            strokeOpacity={0.1 + i * 0.11}
            strokeWidth={22 * scale}
            fill="none"
          />
        ))}
      </Svg>
    </Animated.View>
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
    const near = stand.value * (away < 2 ? 0.5 + 0.5 * Math.cos((Math.PI * away) / 2) : 0);
    const height = (at(a.height, b.height) + 5 * scale * near) * grown;
    const width = at(a.width, b.width) + 1.8 * scale * near;
    return {
      height,
      width,
      left: (size - width) / 2,
      top: (size - height) / 2,
      opacity: grown <= 0 ? 0 : at(a.on, b.on),
      transform: [
        { rotate: `${at(a.angle, b.angle)}rad` },
        { translateY: height / 2 - at(a.out, b.out) - 3 * scale * near },
      ],
    };
  });
  return <Animated.View style={[styles.mark, { backgroundColor: color }, style]} />;
});

/** Two thin rings that open from a day's mark: as Home opens, when an entry reaches today, and when a day is picked. */
function Ripple({
  size,
  day,
  total,
  stamp,
  color,
  atOpening = false,
}: {
  size: number;
  day: number | null;
  total: number;
  /** The rings open each time this changes. */
  stamp: number;
  color: string;
  atOpening?: boolean;
}) {
  const reduce = useReduceMotion();
  const clock = useOpening();
  const wave = useSharedValue(0);
  const seen = useRef(stamp);
  useEffect(() => {
    const opening = atOpening && clock.get() < OPENING_MS / 2;
    const changed = seen.current !== stamp;
    seen.current = stamp;
    if (reduce || day == null || !(opening || changed)) return;
    const run = withTiming(1, { duration: 930, easing: Easing.linear });
    wave.set(0);
    wave.set(opening ? withDelay(1150, run) : run);
    return () => {
      cancelAnimation(wave);
      wave.set(0);
    };
  }, [stamp, day, atOpening, reduce, clock, wave]);
  const first = useAnimatedStyle(() => ringAt(wave.value, 0));
  const second = useAnimatedStyle(() => ringAt(wave.value, 0.18));
  if (day == null) return null;
  const { radius } = ringOf(size);
  const angle = angleOf(day, total);
  const place = {
    left: size / 2 + Math.cos(angle) * radius - 18,
    top: size / 2 + Math.sin(angle) * radius - 18,
    borderColor: color,
  };
  return (
    <>
      <Animated.View style={[styles.ripple, place, first]} />
      <Animated.View style={[styles.ripple, place, second]} />
    </>
  );
}

function ringAt(wave: number, start: number) {
  'worklet';
  const t = Math.min(1, Math.max(0, (wave - start) / (1 - 0.18)));
  const open = 1 - (1 - t) * (1 - t);
  return { opacity: t <= 0 || t >= 1 ? 0 : (1 - t) * 0.9, transform: [{ scale: 0.1 + 0.9 * open }] };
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
  onPress,
  onRelease,
}: {
  size: number;
  lastDay: number;
  total: number;
  onSlideToDay?: (day: number) => void;
  /** A finger came down, at this point of the ring from its middle (each way -1 to 1), and left again. */
  onPress: (x: number, y: number) => void;
  onRelease: () => void;
}) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const live = useRef({ size, lastDay, total, onSlideToDay, onPress, onRelease });
  useLayoutEffect(() => {
    live.current = { size, lastDay, total, onSlideToDay, onPress, onRelease };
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
        ref.current?.measure((_x, _y, _w, _h, x, y) => {
          origin = { x, y };
          const { size: side, onPress: lean } = live.current;
          const at = (v: number) => Math.min(1, Math.max(-1, (v * 2) / side - 1));
          lean(at(pageX - x), at(pageY - y));
        });
        if (!live.current.onSlideToDay) return;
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
        live.current.onRelease();
        // After the press that ends with this touch, which asks whether it was a slide.
        setTimeout(() => {
          on = false;
        }, 0);
      },
    };
  });
  return [ref, handlers] as const;
}

const dialInk = themedValue(() =>
  getScheme() === 'dark'
    ? { shade: '#000000', shadeOpacity: 0.16, light: '#9EC5FC', lightOpacity: 0.2, sweep: '#9EC5FC' }
    : { shade: '#182236', shadeOpacity: 0.035, light: '#CFE0FE', lightOpacity: 0.75, sweep: '#6098F0' }
);

const styles = themedValue(() =>
  StyleSheet.create({
    dial: { alignSelf: 'center' },
    mark: { position: 'absolute', borderRadius: 3 },
    markShadows: { transform: [{ translateX: 1 }, { translateY: 4 }] },
    face: {
      position: 'absolute',
      borderRadius: 999,
      overflow: 'hidden',
      backgroundColor: theme.colors.home.surface,
    },
    faceShadow: {
      overflow: 'visible',
      boxShadow: getScheme() === 'dark' ? '0px 7px 22px rgba(0,0,0,0.6)' : '0px 7px 20px rgba(24,34,54,0.13)',
    },
    ripple: { position: 'absolute', width: 36, height: 36, borderRadius: 18, borderWidth: 1.6 },
    hit: { width: 14, height: 44, marginTop: 8 },
    center: { justifyContent: 'center', alignItems: 'center' },
  })
);
