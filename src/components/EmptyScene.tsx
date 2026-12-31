import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { CONTENT_ENTER } from '@/lib/animation';
import { SoftLight } from './SoftLight';

const SIZE = 64;
/** Where each of the twelve marks starts and ends, from the middle. */
const INNER = 26;
const OUTER = 32;

const MARKS = Array.from({ length: 12 }, (_, i) => {
  const angle = -Math.PI / 2 + (i / 12) * 2 * Math.PI;
  const at = (r: number) => ({ x: SIZE / 2 + Math.cos(angle) * r, y: SIZE / 2 + Math.sin(angle) * r });
  return { from: at(INNER), to: at(OUTER) };
});

/** What the page is about. Every page shows the same dial, so this only names the page where it is used. */
export type Scene =
  'ledger' | 'plan' | 'grow' | 'wish' | 'chart' | 'people' | 'search' | 'clear' | 'calendar';

/**
 * What an empty page shows over its words: a small dial like Home's with nothing on it, its first mark lit. On a page the
 * soft light sits behind it (`light`); a sheet has none. Decorative, so it is out of the reading order.
 */
export function EmptyScene({ light = false }: { scene?: Scene; light?: boolean }) {
  return (
    <Animated.View
      entering={CONTENT_ENTER}
      style={styles.dial}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {light && <SoftLight size={300} />}
      <Svg width={SIZE} height={SIZE}>
        {MARKS.map(({ from, to }, i) => (
          <Line
            key={i}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke={i === 0 ? theme.colors.today : theme.colors.inkOff}
            strokeWidth={1.6}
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
