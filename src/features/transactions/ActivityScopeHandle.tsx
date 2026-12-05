import { useEffect, useRef, useState } from 'react';
import { Pressable, PanResponder, View, StyleSheet } from 'react-native';
import { haptics } from '@/lib/haptics';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';

/** How far a vertical drag must travel to count as a drag rather than a tap. */
const DRAG_PX = 20;

/** Which scope a vertical drag ending `dy` away asks for: up folds the month into its week, down opens it again. */
export function scopeForDrag(dy: number, current: 'week' | 'month'): 'week' | 'month' | null {
  if (dy < -DRAG_PX && current === 'month') return 'week';
  if (dy > DRAG_PX && current === 'week') return 'month';
  return null;
}

/**
 * The grey bar under the calendar: tap it to swap the month for its week and back, or drag it up (the week) or down
 * (the month). It does what the Week | Month switch in the header does, from where the thumb already is.
 */
export function ActivityScopeHandle({
  scope,
  onScope,
}: {
  scope: 'week' | 'month';
  onScope: (scope: 'week' | 'month') => void;
}) {
  const live = useRef({ scope, onScope });
  useEffect(() => {
    live.current = { scope, onScope };
  });
  // The ref is only read inside the gesture's callbacks.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderRelease: (_, g) => {
        const { scope: now, onScope: set } = live.current;
        const wanted = scopeForDrag(g.dy, now);
        if (wanted) {
          haptics.tap();
          set(wanted);
        } else if (Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6) {
          haptics.tap();
          set(now === 'month' ? 'week' : 'month');
        }
      },
    })
  );
  return (
    <View {...pan.panHandlers}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={scope === 'month' ? 'Show the week only' : 'Show the whole month'}
        onPress={() => undefined}
        style={styles.hit}
      >
        <View style={styles.bar} />
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hit: { minHeight: 26, alignItems: 'center', justifyContent: 'center' },
    bar: { width: 38, height: 4.5, borderRadius: 3, backgroundColor: homeInk.divider },
  })
);
