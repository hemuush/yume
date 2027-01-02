import Svg, { Circle, Path } from 'react-native-svg';
import { View } from 'react-native';
import { theme } from '@/constants/theme';

const WIDTH = 72;
const HEIGHT = 42;
const RADIUS = 30;
const STROKE = 8;
const LEFT = WIDTH / 2 - RADIUS;
const FOOT = HEIGHT - STROKE / 2 - 1;
const ARC = `M${LEFT} ${FOOT}A${RADIUS} ${RADIUS} 0 0 1 ${WIDTH - LEFT} ${FOOT}`;
const LENGTH = Math.PI * RADIUS;

/** A half ring that fills from the left with `pct` (0-100). Decorative: the words beside it say the same. */
export function ArcGauge({
  pct,
  color = theme.colors.data,
  width = WIDTH,
}: {
  pct: number;
  color?: string;
  /** Drawn smaller, in the same shape. */
  width?: number;
}) {
  const filled = (LENGTH * Math.max(0, Math.min(100, pct))) / 100;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={(width * HEIGHT) / WIDTH} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Path d={ARC} fill="none" stroke={theme.colors.track} strokeWidth={STROKE} strokeLinecap="round" />
        {filled > 0 ? (
          <Path
            d={ARC}
            fill="none"
            stroke={color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${LENGTH}`}
          />
        ) : (
          // Nothing out yet: a dot marks where the ring starts from.
          <Circle cx={LEFT} cy={FOOT} r={STROKE / 2} fill={color} />
        )}
      </Svg>
    </View>
  );
}
