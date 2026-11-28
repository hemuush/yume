import { type Component, useCallback, useMemo, useState } from 'react';
import type { HostInstance, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HEADER } from '@/components/headerMetrics';
import {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
  SharedValue,
} from 'react-native-reanimated';

/** What SkyHeader needs to follow the list: pass it as `collapse`. */
export interface CollapsingHeader {
  /** The list's vertical offset, which drives the header. */
  scrollY: SharedValue<number>;
  /** How far the header collapses (measured by SkyHeader): the scroll over which it shrinks. */
  distance: SharedValue<number>;
  /** SkyHeader reports its full height and how far it can collapse. */
  onMeasure: (height: number, distance: number) => void;
}

type HeaderMeasure = { height: number; distance: number; viewport: string };
const measuredHeaders = new Map<string, HeaderMeasure>();

/**
 * The shared scroll wiring for a screen whose SkyHeader shrinks as it scrolls: pass `scrollHandler` and
 * `scrollRef` to the screen's Animated.ScrollView (or FlatList), pad its content by `headerHeight`, and pass
 * `collapse` to SkyHeader. `collapsedHeight` is how much of the page the shrunk header covers, for jumps.
 * The header follows the scroll offset without issuing a second scroll after the finger lifts.
 */
export function useCollapsingHeader<T extends HostInstance | Component = ScrollViewInstance>(screen: string) {
  const { width, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const viewport = `${width}:${fontScale}:${top}`;
  const [measure, setMeasure] = useState(() => {
    const cached = measuredHeaders.get(screen);
    if (cached?.viewport === viewport) return cached;
    return { height: top + HEADER.topGap + HEADER.actionSize + HEADER.bottomGap, distance: 0, viewport };
  });
  const scrollY = useSharedValue(0);
  const distance = useSharedValue(measure.distance);
  // A ScrollView's by default; a FlatList screen names its own list instance type.
  const scrollRef = useAnimatedRef<T>();
  const onMeasure = useCallback(
    (h: number, d: number) => {
      const next = { height: h, distance: d, viewport };
      measuredHeaders.set(screen, next);
      distance.set(d);
      setMeasure((previous) =>
        previous.height === h && previous.distance === d && previous.viewport === viewport ? previous : next
      );
    },
    [distance, screen, viewport]
  );

  // Scroll events are throttled, so the last one before the list comes to rest can be a few points short of
  // where it stopped. Reading the final offset again when the finger lifts and when the momentum ends keeps the
  // header in step with the list: a list left at its top always reads 0, never a stale "a little scrolled" that
  // leaves the controls under the title half faded. This only records the offset; it never scrolls or snaps.
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
    onEndDrag: (e) => {
      scrollY.value = e.contentOffset.y;
    },
    onMomentumEnd: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  // Keyboard-aware views also track their offset in JS; keep their existing scroll handler intact.
  const onJsScroll = useCallback((y: number) => scrollY.set(y), [scrollY]);
  // Those views also hand this to onScrollEndDrag and onMomentumScrollEnd, for the same reason as the native
  // handler above: where the list stops is always recorded, even when the last throttled scroll event missed it.
  const onJsScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => scrollY.set(e.nativeEvent.contentOffset.y),
    [scrollY]
  );

  // A list that remounts (a new key) starts at its top without a scroll event: open the header with it.
  const resetScroll = useCallback(() => scrollY.set(0), [scrollY]);

  const collapse: CollapsingHeader = useMemo(
    () => ({ scrollY, distance, onMeasure }),
    [scrollY, distance, onMeasure]
  );
  return {
    collapse,
    headerHeight: measure.height,
    collapsedHeight: measure.height - measure.distance,
    scrollHandler,
    scrollRef,
    resetScroll,
    onJsScroll,
    onJsScrollEnd,
  };
}
