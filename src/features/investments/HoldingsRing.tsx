import { memo, useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { homeInk } from '@/features/home/homeInk';
import { theme } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { haptics } from '@/lib/haptics';
import { timing } from '@/lib/animation';
import { DURATIONS } from '@/lib/motionTimings';
import type { Holding } from '@/lib/portfolio';
import { getScheme } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';
import { KIND_ICON, ringOrder, type HoldingTone } from './holdingTone';
import { arcsOf, hitTest, RING, sliceOf, turnTo, type Slice } from './ringGeometry';

const BOX = RING.half * 2;
const VIEW_BOX = `${-RING.half} ${-RING.half} ${BOX} ${BOX}`;
/** How faint the other slices get while one is picked. */
const REST = 0.32;

/**
 * The holdings as a ring round their worth. Each slice is a holding; its darker end is what it earned. A tap turns
 * that slice to the top and hands it over, and a tap in the middle goes back to all of them. Decorative for a screen
 * reader: the middle and the list under it say the same in words.
 */
export const HoldingsRing = memo(function HoldingsRing({
  holdings,
  tones,
  pickedId,
  onPick,
  size,
  plain,
  children,
}: {
  holdings: Holding[];
  tones: Map<string, HoldingTone>;
  pickedId: string | null;
  onPick: (id: string | null) => void;
  /** The ring's side, in dp. */
  size: number;
  /** Amounts are hidden: the slices do not show what was earned. */
  plain: boolean;
  /** What stands in the middle. */
  children: React.ReactNode;
}) {
  const reduce = useReduceMotion();
  const scale = size / BOX;
  const { order, arcs, slices } = useMemo(() => {
    const live = ringOrder(holdings.filter((h) => h.valueMinor > 0));
    const places = arcsOf(live.map((h) => h.valueMinor));
    const share = (h: Holding) => (plain || !h.gainMinor ? 0 : h.gainMinor / h.valueMinor);
    return {
      order: live,
      arcs: places,
      slices: live.map((h, i) => ({
        rest: sliceOf(places[i], share(h), live.length === 1),
        picked: sliceOf(places[i], share(h), live.length === 1, true),
      })),
    };
  }, [holdings, plain]);

  const at = order.findIndex((h) => h.id === pickedId);
  const middle = at < 0 ? null : arcs[at].middle;
  const turn = useSharedValue(0);
  const open = useSharedValue(at < 0 ? 0 : 1);
  // Where the ring stands once it has turned: what a touch is measured against.
  const settled = useRef(0);
  useEffect(() => {
    const next = middle === null ? 0 : turnTo(middle, settled.current);
    settled.current = next;
    turn.value = reduce ? next : withTiming(next, timing(DURATIONS.zoom));
    open.value = reduce
      ? Number(middle !== null)
      : withTiming(Number(middle !== null), timing(DURATIONS.standard));
  }, [middle, reduce, turn, open]);

  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}rad` }] }));
  const others = useAnimatedStyle(() => ({ opacity: 1 - (1 - REST) * open.value }));
  const front = useAnimatedStyle(() => ({ opacity: open.value }));

  const draw = (slice: Slice, holding: Holding) => (
    <Path key={holding.id} d={slice.whole} fill={tones.get(holding.id)?.fill ?? theme.colors.home.control} />
  );
  const drawEarned = (slice: Slice, holding: Holding) =>
    slice.earned && (
      <Path key={`${holding.id}-earned`} d={slice.earned} fill={tones.get(holding.id)?.earned} />
    );

  return (
    <Pressable
      accessible={false}
      style={{ width: size, height: size }}
      onPress={(event) => {
        const hit = hitTest(
          event.nativeEvent.locationX / scale - RING.half,
          event.nativeEvent.locationY / scale - RING.half,
          arcs,
          settled.current
        );
        if (hit === null || (hit === 'middle' && at < 0)) return;
        haptics.tap();
        onPick(hit === 'middle' || hit === at ? null : order[hit].id);
      }}
    >
      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[StyleSheet.absoluteFill, others]}>
          <Animated.View style={[StyleSheet.absoluteFill, spin]}>
            <Svg width={size} height={size} viewBox={VIEW_BOX}>
              {order.length === 0 && (
                <Circle
                  r={(RING.inner + RING.outer) / 2}
                  fill="none"
                  stroke={theme.colors.home.control}
                  strokeWidth={RING.outer - RING.inner}
                />
              )}
              {order.map((h, i) => draw(slices[i].rest, h))}
              {order.map((h, i) => drawEarned(slices[i].rest, h))}
            </Svg>
          </Animated.View>
          {order.map((h, i) => (
            <SliceIcon
              key={h.id}
              slice={slices[i].rest}
              holding={h}
              tone={tones.get(h.id)}
              turn={turn}
              size={size}
            />
          ))}
        </Animated.View>
        {at >= 0 && (
          <Animated.View style={[StyleSheet.absoluteFill, front]}>
            <Animated.View style={[StyleSheet.absoluteFill, spin]}>
              <Svg width={size} height={size} viewBox={VIEW_BOX}>
                {draw(slices[at].picked, order[at])}
                {drawEarned(slices[at].picked, order[at])}
              </Svg>
            </Animated.View>
            <SliceIcon
              slice={slices[at].picked}
              holding={order[at]}
              tone={tones.get(order[at].id)}
              turn={turn}
              size={size}
            />
          </Animated.View>
        )}
        <Svg width={size} height={size} viewBox={VIEW_BOX} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="ring-well" cx="50%" cy="50%" r="50%">
              <Stop offset="0.86" stopColor={theme.shadow.card.shadowColor} stopOpacity={wellShade()} />
              <Stop offset="1" stopColor={theme.shadow.card.shadowColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cy={3} r={RING.inner} fill="url(#ring-well)" />
          <Circle r={RING.well} fill={theme.colors.surface} />
        </Svg>
      </View>
      <View pointerEvents="none" style={styles.middle}>
        <View style={{ width: RING.well * 2 * scale - 22 }}>{children}</View>
      </View>
    </Pressable>
  );
});

const wellShade = () => (getScheme() === 'dark' ? 0.34 : 0.13);

/** A holding's picture, kept upright while the ring turns under it. */
function SliceIcon({
  slice,
  holding,
  tone,
  turn,
  size,
}: {
  slice: Slice;
  holding: Holding;
  tone: HoldingTone | undefined;
  turn: SharedValue<number>;
  size: number;
}) {
  const angle = slice.icon?.angle ?? 0;
  const radius = ((slice.icon?.radius ?? 0) * size) / BOX;
  const place = useAnimatedStyle(() => ({
    transform: [
      { translateX: radius * Math.sin(angle + turn.value) },
      { translateY: -radius * Math.cos(angle + turn.value) },
    ],
  }));
  if (!slice.icon) return null;
  return (
    <Animated.View style={[styles.icon, { left: size / 2 - 9, top: size / 2 - 9 }, place]}>
      <Feather name={KIND_ICON[holding.kind ?? 'other']} size={16} color={tone?.onFill ?? homeInk.text} />
    </Animated.View>
  );
}

/** The soft light behind the ring, as wide as its card. */
export function RingGlow({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Defs>
        <RadialGradient id="ring-glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0.62" stopColor={homeInk.glow} stopOpacity={homeInk.glowOpacity} />
          <Stop offset="1" stopColor={homeInk.glow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#ring-glow)" />
    </Svg>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    icon: { position: 'absolute', width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  })
);
