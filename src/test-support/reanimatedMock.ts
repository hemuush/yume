import { View, Text, ScrollView, FlatList } from 'react-native';
import { useRef } from 'react';

/**
 * Stand-in for react-native-reanimated (its own mock needs the native worklets runtime): Animated.View,
 * chainable FadeIn builders, ReduceMotion, no-op hooks. Use via jest.mock factory; `require` it lazily inside.
 */
const mockCancelAnimation = jest.fn();

export function createReanimatedMock() {
  const chainable = () => chainableProxy;
  const chainableProxy: any = new Proxy(chainable, { get: () => chainable });
  return {
    __esModule: true,
    // Text too: PrimaryButton renders a ReanimatedAnimated.Text for its label.
    default: { View, Text, ScrollView, FlatList, createAnimatedComponent: (Component: unknown) => Component },
    FadeIn: chainableProxy,
    FadeInDown: chainableProxy,
    FadeOut: chainableProxy,
    FadeOutDown: chainableProxy,
    LinearTransition: chainableProxy,
    ReduceMotion: { System: 'system' },
    // Only decides how a removed subtree animates on the phone; here it just shows what it wraps.
    LayoutAnimationConfig: ({ children }: { children: unknown }) => children,
    // A real useRef, not a fresh object per render: otherwise a rerender would "reset" a shared value and
    // defeat tests that check state survives across renders.
    useSharedValue: (initial: unknown) =>
      useRef({
        value: initial,
        set(v: unknown) {
          this.value = v;
        },
        get() {
          return this.value;
        },
      }).current,
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useDerivedValue: (fn: () => unknown) => ({
      get value() {
        return fn();
      },
      get: fn,
    }),
    // Home's month ring and the debt tick draw through animated SVG props.
    useAnimatedProps: (fn: () => unknown) => fn(),
    interpolate: (value: number, input: number[], output: number[]) => {
      const i = Math.max(
        0,
        input.findIndex((x, k) => value <= x || k === input.length - 1)
      );
      return output[Math.min(i, output.length - 1)];
    },
    Extrapolation: { CLAMP: 'clamp' },
    withRepeat: (toValue: unknown) => toValue,
    withTiming: (toValue: unknown) => toValue,
    withSpring: (toValue: unknown) => toValue,
    withDelay: (_delay: number, value: unknown) => value,
    cancelAnimation: (...args: unknown[]) => mockCancelAnimation(...args),
    // src/lib/animation.ts builds its shared curve at import time.
    Easing: {
      out: (f: unknown) => f,
      in: (f: unknown) => f,
      inOut: (f: unknown) => f,
      cubic: (t: number) => t,
      quad: (t: number) => t,
      bezier: () => (t: number) => t,
      linear: (t: number) => t,
    },
    // A scroll handler that runs its onScroll when a test hands the list an event, and a reaction that never runs
    // outside a real UI thread.
    useAnimatedScrollHandler:
      (handlers: ((e: unknown) => void) | { onScroll?: (e: unknown) => void }) =>
      (event?: { nativeEvent?: unknown }) => {
        const onScroll = typeof handlers === 'function' ? handlers : handlers.onScroll;
        if (event?.nativeEvent) onScroll?.(event.nativeEvent);
      },
    // The shared collapsing header (useCollapsingHeader): a plain ref, and a settle that does nothing.
    useAnimatedRef: () => useRef(null),
    scrollTo: () => {},
    useAnimatedReaction: () => {},
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
  };
}
