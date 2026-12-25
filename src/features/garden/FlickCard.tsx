import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import ReanimatedAnimated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { haptics } from '@/lib/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';
import { clampSpin, DEG_PER_DP, foldAngle, frontShowing, restAngle } from './flickSpin';

/** A soft landing with almost no overshoot. */
const SPRING = { mass: 1, stiffness: 40, damping: 12 };
/** The most the card leans in its own plane while dragged off-centre. */
const MAX_LEAN = 28;

/**
 * A card that can be flicked so it spins and tumbles in 3D, then settles flat on whichever face it was heading
 * for. Only a mostly sideways drag picks it up, so a vertical one still scrolls the page; once held it follows
 * the finger both ways, and a touch catches it mid-spin. With reduced motion it is a still card.
 *
 * The two faces turn side by side and swap by opacity: Android reads `backfaceVisibility` wrongly once a view
 * is turned about two axes.
 */
export function FlickCard({ front, back }: { front: ReactNode; back: ReactNode }) {
  const reduce = useReduceMotion();
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const rz = useSharedValue(0);
  const spinning = useRef(false);
  const flying = useRef(0);
  const start = useRef({ rx: 0, ry: 0, dx: 0, dy: 0 });
  const size = useRef({ width: 1, height: 1 });
  const grip = useRef({ x: 0, y: 0 });
  const reduceRef = useRef(reduce);
  useLayoutEffect(() => {
    reduceRef.current = reduce;
    if (!reduce) return;
    cancelAnimation(rx);
    cancelAnimation(ry);
    cancelAnimation(rz);
    spinning.current = false;
    rx.set(0);
    ry.set(0);
    rz.set(0);
  }, [reduce, rx, ry, rz]);

  // eslint-disable-next-line react-hooks/refs -- the refs are only read inside gesture callbacks, see useSwipeStep
  const [pan] = useState(() => {
    // Each axis folds its turns away as it lands; the card is at rest once both have.
    const land = (axis: 'x' | 'y', angle: number) => {
      (axis === 'x' ? rx : ry).set(foldAngle(angle));
      flying.current -= 1;
      if (flying.current > 0) return;
      spinning.current = false;
      haptics.tap();
    };
    const settle = (speedX: number, speedY: number) => {
      const toX = restAngle(rx.get(), speedX, 360);
      const toY = restAngle(ry.get(), speedY, 180);
      spinning.current = true;
      flying.current = 2;
      rx.set(
        withSpring(toX, { ...SPRING, velocity: speedX }, (finished) => {
          'worklet';
          if (finished) runOnJS(land)('x', toX);
        })
      );
      ry.set(
        withSpring(toY, { ...SPRING, velocity: speedY }, (finished) => {
          'worklet';
          if (finished) runOnJS(land)('y', toY);
        })
      );
      rz.set(withSpring(0, SPRING));
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: () => !reduceRef.current && spinning.current,
      onMoveShouldSetPanResponder: (_, g) =>
        !reduceRef.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderGrant: (e, g) => {
        cancelAnimation(rx);
        cancelAnimation(ry);
        cancelAnimation(rz);
        spinning.current = false;
        start.current = { rx: rx.get(), ry: ry.get(), dx: g.dx, dy: g.dy };
        const { locationX, locationY } = e.nativeEvent;
        grip.current = {
          x: locationX / size.current.width - 0.5,
          y: locationY / size.current.height - 0.5,
        };
      },
      onPanResponderMove: (_, g) => {
        const dx = g.dx - start.current.dx;
        const dy = g.dy - start.current.dy;
        ry.set(start.current.ry + dx * DEG_PER_DP);
        rx.set(start.current.rx - dy * DEG_PER_DP);
        const lean = (grip.current.x * dy - grip.current.y * dx) * 0.12;
        rz.set(Math.max(-MAX_LEAN, Math.min(MAX_LEAN, lean)));
      },
      // PanResponder speeds are dp a millisecond.
      onPanResponderRelease: (_, g) =>
        settle(clampSpin(-g.vy * 1000 * DEG_PER_DP), clampSpin(g.vx * 1000 * DEG_PER_DP)),
      onPanResponderTerminate: () => settle(0, 0),
      // Once held, the page does not take the finger back to scroll.
      onPanResponderTerminationRequest: () => false,
    });
  });

  const frontStyle = useAnimatedStyle(() => ({
    opacity: frontShowing(rx.value, ry.value) ? 1 : 0,
    transform: [
      { perspective: 1100 },
      { rotateZ: `${rz.value}deg` },
      { rotateX: `${rx.value}deg` },
      { rotateY: `${ry.value}deg` },
    ],
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: frontShowing(rx.value, ry.value) ? 0 : 1,
    transform: [
      { perspective: 1100 },
      { rotateZ: `${rz.value}deg` },
      { rotateX: `${rx.value}deg` },
      { rotateY: `${ry.value + 180}deg` },
    ],
  }));

  return (
    <View
      {...pan.panHandlers}
      style={styles.card}
      onLayout={(e) => {
        size.current = e.nativeEvent.layout;
      }}
    >
      {/* The faces take no touches of their own, so the start point of a drag is measured on the whole card. */}
      <ReanimatedAnimated.View pointerEvents="none" style={frontStyle}>
        {front}
      </ReanimatedAnimated.View>
      {!reduce && (
        <ReanimatedAnimated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, backStyle]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {back}
        </ReanimatedAnimated.View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // Above what follows it on the page, so a spinning corner passes over and not under.
    card: { zIndex: 5 },
  })
);
