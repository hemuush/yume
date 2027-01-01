import { useTabIndicator, useTabTrack } from '@/hooks/useTabIndicator';
import { Animated, View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { pickStyles } from './pickStyles';
import { theme } from '@/constants/theme';
import { FIRST_FILL } from '@/lib/color';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { tooTight } from '@/lib/tooTight';

import { themedStyles } from '@/theme/themedStyles';

/** How far the picked pill stands inside the track, and the room between two tabs. */
const PAD = 3;
const GAP = 4;
/** The tabs are drawn lower than a finger needs; this is the reach above and below them. */
const SLOP = { top: 5, bottom: 5 } as const;

/**
 * The switch of a page or a sheet, drawn like `SegmentedControl`, with light tap feedback. When the longest word would
 * not fit a choice's share of the row (five types on a phone at large text), the tabs wrap two to a row.
 */
export function SheetTabs<T extends string>({
  options,
  value,
  onChange,
  onReselect,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  /** The picked tab tapped again, where that has something to do (Reports' Custom: other dates). */
  onReselect?: (value: T) => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const { width: track, onLayout } = useTabTrack();
  const available = track ? track - 2 * PAD - (options.length - 1) * GAP : undefined;
  const wrap = tooTight(options, width, fontScale, available, 4);
  const indicator = useTabIndicator(
    wrap ? 0 : track,
    options.findIndex((o) => o.value === value),
    options.length,
    PAD,
    GAP
  );
  return (
    <View
      onLayout={onLayout}
      style={[pickStyles.track, wrap && pickStyles.trackTall, styles.row, wrap && styles.rowWrap]}
      accessibilityRole="tablist"
    >
      {!wrap && indicator && (
        <Animated.View pointerEvents="none" style={[pickStyles.picked, styles.indicator, indicator]} />
      )}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              const next = active ? onReselect : onChange;
              if (!next) return;
              haptics.tap();
              next(option.value);
            }}
            hitSlop={wrap ? undefined : SLOP}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={withPressed([
              styles.tab,
              wrap && styles.tabWrap,
              // Its own pill until the row has been measured, and always when it wraps.
              (wrap || !indicator) && active && pickStyles.picked,
            ])}
          >
            <Text style={[pickStyles.word, active && pickStyles.wordPicked]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', marginBottom: 12, padding: PAD, gap: GAP },
    tab: {
      flex: 1,
      minHeight: 38,
      paddingHorizontal: 2,
      paddingVertical: 4,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: FIRST_FILL,
    },
    rowWrap: { flexWrap: 'wrap' },
    // A share of the row that fits two to a line (a zero basis would let all of them squeeze onto one).
    tabWrap: { flex: undefined, flexGrow: 1, flexBasis: '45%', minHeight: 44 },
    // Moves with the chosen tab.
    indicator: { position: 'absolute', start: PAD, top: PAD, bottom: PAD },
  })
);
