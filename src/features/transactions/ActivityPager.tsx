import { View, StyleSheet } from 'react-native';
import { themedStyles } from '@/theme/themedStyles';
import ReanimatedAnimated from 'react-native-reanimated';
import { useSwipePager } from '@/hooks/useSwipePager';

/**
 * Three pages in a row (the period before, this one, the period after) that follow the finger. The pages beside this
 * one are only there to slide in: dates, no data, nothing to press. Past the newest or oldest period the drag resists.
 */
export function ActivityPager({
  periodKey,
  canBack,
  canForward,
  onStep,
  before,
  after,
  children,
}: {
  /** Changes when a new period has landed, which is when the row slides back to centre. */
  periodKey: string;
  canBack: boolean;
  canForward: boolean;
  onStep: (direction: -1 | 1) => void;
  before: React.ReactNode;
  after: React.ReactNode;
  children: React.ReactNode;
}) {
  const { panHandlers, rowStyle, onLayout } = useSwipePager({ onStep, canBack, canForward, periodKey });
  // Only the current page participates in layout. Width measurement is for
  // gestures alone: the first frame already has the correct date and height.
  return (
    <View style={styles.clip} onLayout={onLayout} {...panHandlers}>
      <ReanimatedAnimated.View style={rowStyle}>
        <View
          style={styles.before}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {before}
        </View>
        {children}
        <View
          style={styles.after}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {after}
        </View>
      </ReanimatedAnimated.View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    clip: { overflow: 'hidden' },
    before: { position: 'absolute', top: 0, width: '100%', left: '-100%' },
    after: { position: 'absolute', top: 0, width: '100%', left: '100%' },
  })
);
