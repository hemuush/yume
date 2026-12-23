import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';
import { homeTones } from './homeTones';
import { openingPart, useOpening } from './homeOpening';

const ArcCircle = Animated.createAnimatedComponent(Circle);
const STROKE = 4.5;
const GLIDE_MS = 560;

/** How much of the daily goal today has used, as a small ring. Decorative: the row says the same in words. */
export function DayRing({ share, color, size }: { share: number; color: string; size: number }) {
  const clock = useOpening();
  const value = useDrawnValue('home-day-ring', Math.min(1, Math.max(0, share)), GLIDE_MS);
  const radius = (size - STROKE) / 2;
  const round = 2 * Math.PI * radius;
  const props = useAnimatedProps(() => ({
    strokeDashoffset: round * (1 - value.value * openingPart(clock.value, 420, 800)),
  }));
  const place = { cx: size / 2, cy: size / 2, r: radius, fill: 'none', strokeWidth: STROKE };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size}>
        <Circle {...place} stroke={homeTones.bar} />
        {share > 0 && (
          <ArcCircle
            {...place}
            animatedProps={props}
            stroke={color}
            strokeLinecap="round"
            strokeDasharray={`${round} ${round}`}
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        )}
      </Svg>
    </View>
  );
}
