import {
  View,
  Pressable,
  Animated,
  StyleSheet,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { Text } from '@/components/Text';
import { pickStyles } from './pickStyles';
import { theme } from '@/constants/theme';
import { FIRST_FILL } from '@/lib/color';
import { haptics } from '@/lib/haptics';
import { usePressScale } from '@/hooks/usePressScale';
import { withPressedTint } from '@/lib/pressed';
import { tooTight } from '@/lib/tooTight';
import { useTabIndicator, useTabTrack } from '@/hooks/useTabIndicator';

import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** How far the picked pill stands inside the track, all the way round. */
const PAD = 3;
/** The pills are drawn lower than a finger needs; this is the reach above and below them. */
const SLOP = { top: 5, bottom: 5 } as const;
const COMPACT_SLOP = { top: 7, bottom: 7 } as const;

interface Props<T extends string> {
  options: { label: string; value: T }[];
  /** No selection while a saved entry is still being read. */
  value: T | null;
  onChange: (value: T) => void;
  /** In a header, which has its own space below: no gap under the switch. */
  onBand?: boolean;
  disabled?: boolean;
  /** A lower switch, for a heading's row or under a screen's title. */
  compact?: boolean;
}

/**
 * A row of words in one pill, the chosen one on a smaller sky pill: that pill is measured from the track, moves with the
 * native driver and glides to the tapped choice. Reduce motion: it jumps.
 */
export function SegmentedControl<T extends string>(props: Props<T>) {
  const { width, fontScale } = useWindowDimensions();
  const { width: track, onLayout } = useTabTrack();
  // A switch of three or more choices becomes rows of two plain tabs when its longest word would not fit.
  const stacked = tooTight(props.options, width, fontScale, track ? track - 2 * PAD : undefined);
  const indicator = useTabIndicator(
    stacked ? 0 : track,
    props.options.findIndex((o) => o.value === props.value),
    props.options.length,
    PAD
  );
  if (stacked) return <StackedSwitch {...props} measure={onLayout} />;
  const { options, value, onChange, onBand, compact = false, disabled = false } = props;
  return (
    <View
      style={[
        pickStyles.track,
        styles.wrap,
        (onBand || compact) && styles.wrapFlush,
        disabled && styles.disabled,
      ]}
      onLayout={onLayout}
      accessibilityRole="tablist"
    >
      {indicator && (
        <Animated.View pointerEvents="none" style={[pickStyles.picked, styles.indicator, indicator]} />
      )}
      {options.map((opt) => (
        <Segment
          key={opt.value}
          active={opt.value === value}
          filled={!indicator && opt.value === value}
          label={opt.label}
          disabled={disabled}
          compact={compact}
          onPress={() => onChange(opt.value)}
        />
      ))}
    </View>
  );
}

/** Every choice stays on screen: two to a row, each tab as wide as half the track. */
function StackedSwitch<T extends string>({
  options,
  value,
  onChange,
  onBand,
  compact,
  disabled = false,
  measure,
}: Props<T> & { measure: (event: LayoutChangeEvent) => void }) {
  const { accent } = useAccent();
  return (
    <View
      onLayout={measure}
      style={[
        pickStyles.track,
        pickStyles.trackTall,
        styles.stackTrack,
        (onBand || compact) && styles.wrapFlush,
        disabled && styles.disabled,
      ]}
      accessibilityRole="tablist"
    >
      {Array.from({ length: Math.ceil(options.length / 2) }, (_, i) => options.slice(i * 2, i * 2 + 2)).map(
        (row, index) => (
          <View key={index} style={styles.stackRow}>
            {row.map((opt) => {
              const active = opt.value === value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active, disabled }}
                  disabled={disabled}
                  onPress={() => {
                    if (active) return;
                    haptics.tap();
                    onChange(opt.value);
                  }}
                  style={withPressedTint(accent, [styles.stackTab, active && pickStyles.picked])}
                >
                  <Text style={[pickStyles.word, active && pickStyles.wordPicked]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )
      )}
    </View>
  );
}

function Segment({
  active,
  label,
  onPress,
  filled,
  disabled,
  compact,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  /** Draws its own pill until the track has been measured. */
  filled: boolean;
  disabled: boolean;
  compact: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.98);
  return (
    <AnimatedPressable
      style={[styles.segment, compact && styles.segmentCompact, filled && pickStyles.picked, animatedStyle]}
      onPress={() => {
        // A light tick when the choice actually changes — every switch in the app gets it here.
        if (active || disabled) return;
        haptics.tap();
        onPress();
      }}
      disabled={disabled}
      hitSlop={compact ? COMPACT_SLOP : SLOP}
      accessibilityRole="tab"
      accessibilityState={{ selected: active, disabled }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
    >
      <Text style={[pickStyles.word, active && pickStyles.wordPicked]}>{label}</Text>
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      padding: PAD,
      marginBottom: theme.space.group,
    },
    // Moves with the chosen segment.
    indicator: { position: 'absolute', top: PAD, bottom: PAD, start: PAD },
    segment: {
      flex: 1,
      minHeight: 38,
      paddingVertical: 4,
      // Little side padding: a label such as "Money plan" in the
      // heavier selected weight must stay on one line in a quarter of a 360 dp phone.
      paddingHorizontal: 2,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: FIRST_FILL,
    },
    wrapFlush: { marginBottom: 0 },
    segmentCompact: { minHeight: 34, paddingHorizontal: 3 },
    stackTrack: {
      padding: PAD,
      gap: 4,
      marginBottom: theme.space.group,
    },
    stackRow: { flexDirection: 'row', gap: 4 },
    stackTab: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 6,
      paddingHorizontal: 4,
    },
    disabled: { opacity: theme.opacity.disabled },
  })
);
