import { useState } from 'react';
import { View, StyleSheet, LayoutChangeEvent } from 'react-native';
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
  const [width, setWidth] = useState(0);
  const { panHandlers, rowStyle } = useSwipePager({ onStep, canBack, canForward, periodKey, width });
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  return (
    <View style={styles.clip} onLayout={onLayout} {...panHandlers}>
      {width > 0 ? (
        <ReanimatedAnimated.View style={[styles.row, { width: width * 3 }, rowStyle]}>
          <View style={{ width }} pointerEvents="none" importantForAccessibility="no-hide-descendants">
            {before}
          </View>
          <View style={{ width }}>{children}</View>
          <View style={{ width }} pointerEvents="none" importantForAccessibility="no-hide-descendants">
            {after}
          </View>
        </ReanimatedAnimated.View>
      ) : (
        children
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    clip: { overflow: 'hidden' },
    row: { flexDirection: 'row' },
  })
);
