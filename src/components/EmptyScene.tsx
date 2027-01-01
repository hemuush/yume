import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';
import { CONTENT_ENTER } from '@/lib/animation';
import { SoftLight } from './SoftLight';

const SIZE = 72;
/** How far each of the twelve beads stands from the middle, the first one's size and the others'. */
const RADIUS = 30;
const FIRST = 5;
const REST = 3;

const BEADS = Array.from({ length: 12 }, (_, i) => {
  const angle = -Math.PI / 2 + (i / 12) * 2 * Math.PI;
  return { x: SIZE / 2 + Math.cos(angle) * RADIUS, y: SIZE / 2 + Math.sin(angle) * RADIUS };
});

/** What the page is about. Every page shows the same dial, so this only names the page where it is used. */
export type Scene =
  'ledger' | 'plan' | 'grow' | 'wish' | 'chart' | 'people' | 'search' | 'clear' | 'calendar';

/**
 * What an empty page shows over its words: a small ring of beads like Home's with nothing on it yet, its first one lit. On
 * a page the soft light sits behind it (`light`); a sheet has none. Decorative, so it is out of the reading order.
 */
export function EmptyScene({
  light = false,
  lightHeight,
}: {
  scene?: Scene;
  light?: boolean;
  /** A flatter light, close under an edge that would cut the full one off. */
  lightHeight?: number;
}) {
  return (
    <Animated.View
      entering={CONTENT_ENTER}
      style={styles.dial}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {light && <SoftLight size={300} height={lightHeight} />}
      <Svg width={SIZE} height={SIZE}>
        {BEADS.map(({ x, y }, i) => (
          <Circle
            key={i}
            cx={x}
            cy={y}
            r={i === 0 ? FIRST : REST}
            fill={i === 0 ? theme.colors.coral : homeInk.rest}
          />
        ))}
      </Svg>
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dial: { width: SIZE, height: SIZE },
  })
);
