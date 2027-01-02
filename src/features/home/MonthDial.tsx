import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, PanResponder } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { themedStyles } from '@/theme/themedStyles';
import Svg, { Circle } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { dayAtPoint, daysInMonthOf } from './dialDays';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useContentWidth } from '@/components/ColumnFrame';
import { SCREEN } from '@/components/screenStyles';

const VIEW = 330;
const CENTER = VIEW / 2;
/** The money ring: where its middle line runs, how wide a share of it is, and how wide the picked share grows. */
const RADIUS = 128;
const BAND = 14;
const BAND_PICKED = 22;
/** The pale track under the shares, a little wider so the free part still shows its edge. */
const TRACK = 17;
/** The space left between two shares, along the ring. */
const GAP = 4;
/** The thin line inside it that runs from the 1st to today. */
const INNER = 104;
const LINE = 3;
const ROUND = 2 * Math.PI * RADIUS;
const INNER_ROUND = 2 * Math.PI * INNER;
/** Today's dot on that line, the picked day's, and the white rim both wear. */
const TODAY_R = 6;
const PICKED_R = 5;
const RIM = 2.5;
/** How faint the shares not picked go while one is. */
const DIM = 0.35;
export const MONTH_DIAL_SIZE = 200;
const MIN_BALANCE_DIAL_SIZE = 280;
const MAX_BALANCE_DIAL_SIZE = 300;
/** How much the ring grows while a finger is reading days off it. */
const HELD_SCALE = 1.05;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The month's money as shares of the ring, each a fraction of what it had to spend (from heroSlices). */
export interface DialShares {
  spent: number;
  saved: number;
  due: number;
  free: number;
}
export type DialShareKey = 'spent' | 'saved' | 'due';

/** The ring itself, under everything: what shows of it uncovered is the money still free. */
function EmptyRing() {
  return (
    <Circle cx={CENTER} cy={CENTER} r={RADIUS} stroke={homeInk.ringTrack} strokeWidth={TRACK} fill="none" />
  );
}

/** The ring while Home loads: the shares fill it once the figures are in. */
export function MonthDialSkeleton({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
      <EmptyRing />
    </Svg>
  );
}

/**
 * One stretch of a circle, drawn on clockwise from the top as `shown` goes from 0 to 1: a share of the money on the
 * outer ring, or the days gone on the inner line. `from` and `length` are along that circle.
 */
function Sweep({
  r,
  round,
  from,
  length,
  stroke,
  width,
  opacity = 1,
  cap = 'butt',
  shown,
}: {
  r: number;
  round: number;
  from: number;
  length: number;
  stroke: string;
  width: number;
  opacity?: number;
  cap?: 'butt' | 'round';
  shown: SharedValue<number>;
}) {
  const own = Math.max(0.01, length);
  const drawn = useAnimatedProps(() => {
    const on = shown.get() * round - from;
    return { strokeDashoffset: own - Math.min(own, Math.max(0, on)), strokeOpacity: on > 0 ? opacity : 0 };
  }, [own, from, round, opacity]);
  return (
    <AnimatedCircle
      cx={CENTER}
      cy={CENTER}
      r={r}
      animatedProps={drawn}
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap={cap}
      strokeDasharray={[own, 2 * round]}
      fill="none"
      transform={`rotate(${-90 + (from / round) * 360} ${CENTER} ${CENTER})`}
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

/** The figures' column beside the ring, and the smallest ring that still holds the balance beside it. */
export const SIDE_COLUMN = 104;
const SIDE_GAP = 8;
const MIN_SIDE_DIAL = 240;
const MAX_SIDE_DIAL = 280;

/** The ring's size with the figures in a column to its left, or null where the page has no room for both. */
export function useSideDialSize(): number | null {
  const size = useContentWidth() - 2 * SCREEN.gutter - SIDE_COLUMN - SIDE_GAP;
  return size >= MIN_SIDE_DIAL ? Math.min(MAX_SIDE_DIAL, size) : null;
}

/** Where a day sits on the inner line: the 1st at the top, then clockwise. */
function dayPoint(day: number, total: number) {
  const angle = -Math.PI / 2 + ((day - 1) / total) * 2 * Math.PI;
  return { x: CENTER + Math.cos(angle) * INNER, y: CENTER + Math.sin(angle) * INNER };
}

/** The shares in the order they go round, each with its colour; what is free closes the ring. */
function shareParts(shares: DialShares) {
  const ink = homeInk;
  return [
    { key: 'spent' as const, share: shares.spent, color: ink.shareSpent },
    { key: 'saved' as const, share: shares.saved, color: ink.shareSaved },
    { key: 'due' as const, share: shares.due, color: ink.shareDue },
    { key: 'free' as const, share: shares.free, color: ink.shareFree },
  ].filter((p) => p.share > 0);
}

/** The drawing alone. Memoised: a tap elsewhere on the month card must not draw it again. */
const DialRing = memo(function DialRing({
  today,
  shares,
  focus,
  billDays,
  currentMonth,
  progressLabel,
  selectedDay,
  size,
}: {
  today: string;
  shares?: DialShares | null;
  focus?: DialShareKey | null;
  billDays?: number[];
  currentMonth: boolean;
  progressLabel: string;
  selectedDay: number | null;
  size: number;
}) {
  const reduceMotion = useReduceMotion();
  const month = today.slice(0, 7);
  // The ring draws in clockwise when it opens and when the month changes. Set before the first paint so it never
  // flashes full; with reduced motion it is simply there.
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  useLayoutEffect(() => {
    if (reduceMotion) {
      shown.set(1);
      return;
    }
    shown.set(0);
    shown.set(withTiming(1, { duration: DURATIONS.ringDraw, easing: Easing.out(Easing.cubic) }));
  }, [month, reduceMotion, shown]);
  const total = daysInMonthOf(today);
  const todayDay = currentMonth ? Number(today.slice(8, 10)) : null;
  const gone = todayDay == null ? total : todayDay - 1;
  const listed = shares ? shareParts(shares) : [];
  // Alone on the ring a share closes it; beside others each leaves a small space on either side.
  const gap = listed.length > 1 ? GAP : 0;
  const parts = listed.map((p, i) => {
    const from = listed.slice(0, i).reduce((sum, before) => sum + before.share * ROUND, 0);
    const picked = p.key === focus;
    return {
      ...p,
      from: from + gap / 2,
      length: p.share * ROUND - gap,
      width: picked ? BAND_PICKED : BAND,
      opacity: focus && !picked && p.key !== 'free' ? DIM : 1,
    };
  });
  const todayAt = todayDay != null ? dayPoint(todayDay, total) : null;
  const pickedAt = selectedDay != null ? dayPoint(selectedDay, total) : null;
  const billsTo = (billDays ?? []).filter((d) => todayDay == null || d >= todayDay);
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${progressLabel}.${shares ? ' The ring shows what was spent, saved, still owed in bills and still free.' : ''}${billsTo.length ? ` Bills due on ${billsTo.join(', ')}.` : ''}`}
    >
      <EmptyRing />
      {parts.map((p) => (
        <Sweep
          key={p.key}
          r={RADIUS}
          round={ROUND}
          from={p.from}
          length={p.length}
          stroke={p.color}
          width={p.width}
          opacity={p.opacity}
          shown={shown}
        />
      ))}
      <Circle cx={CENTER} cy={CENTER} r={INNER} stroke={homeInk.lineTrack} strokeWidth={LINE} fill="none" />
      <Sweep
        r={INNER}
        round={INNER_ROUND}
        from={0}
        length={(gone / total) * INNER_ROUND}
        stroke={homeInk.line}
        width={LINE}
        cap="round"
        shown={shown}
      />
      {pickedAt && (
        <Circle
          cx={pickedAt.x}
          cy={pickedAt.y}
          r={PICKED_R}
          fill={theme.colors.onPicked}
          stroke={homeInk.rim}
          strokeWidth={RIM}
        />
      )}
      {todayAt && (
        <Circle
          cx={todayAt.x}
          cy={todayAt.y}
          r={TODAY_R}
          fill={theme.colors.coral}
          stroke={homeInk.rim}
          strokeWidth={RIM}
        />
      )}
    </Svg>
  );
});

/**
 * The month as a money ring: what it had to spend, in shares clockwise from the top (spent, saved, bills still to pay,
 * and what is free), the picked share wider and the rest faint while one is. Inside it a thin line runs from the 1st to
 * today, where the coral dot sits; tap a day on the ring to read it (its dot goes dark on the line). At larger text sizes
 * the balance moves out of the ring.
 */
export function MonthDial({
  today,
  shares = null,
  focus = null,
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
  /** The day the ring counts up to: today, or the month's last day for a past month. */
  today: string;
  /** The month's money in shares of the ring; left out (no income), the ring stays empty. */
  shares?: DialShares | null;
  /** The share picked in the figures beside it: wider, the others faint. */
  focus?: DialShareKey | null;
  /** Day numbers (1–31) with a bill due this month, read out with the ring. */
  billDays?: number[];
  currentMonth: boolean;
  progressLabel: string;
  balance?: React.ReactNode;
  /** The ring's size when it shares its line with the figures; left out, it takes the page's column. */
  balanceDialSize?: number;
  /** The day picked on the ring: its dot on the inner line goes dark, and the figure in the middle speaks for it. */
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
        today={today}
        shares={shares}
        focus={focus}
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
