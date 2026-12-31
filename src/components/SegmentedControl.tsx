import {
  View,
  Pressable,
  Animated,
  StyleSheet,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { Text } from '@/components/Text';
import { AccentRule } from './AccentRule';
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

/** The track's inner padding, which the pill sits inside. */
const PAD = 4;

interface Props<T extends string> {
  options: { label: string; value: T }[];
  /** No selection while a saved entry is still being read. */
  value: T | null;
  onChange: (value: T) => void;
  /** In a header, which has its own space below: no gap under the switch. */
  onBand?: boolean;
  disabled?: boolean;
  /** A smaller switch inside a card's heading row: 36 tall, with the touch area kept at 44. */
  compact?: boolean;
}

/**
 * A pill switch: one theme-ink pill, measured from the track and moved with the native driver, glides to the
 * tapped choice instead of each segment snapping its own background. Reduce motion: it jumps.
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
      style={[styles.wrap, (onBand || compact) && styles.wrapFlush, disabled && styles.disabled]}
      onLayout={onLayout}
      accessibilityRole="tablist"
    >
      {indicator && (
        <Animated.View pointerEvents="none" style={[styles.indicator, indicator]}>
          <AccentRule />
        </Animated.View>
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
      style={[styles.stackTrack, (onBand || compact) && styles.wrapFlush, disabled && styles.disabled]}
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
                  style={withPressedTint(accent, styles.stackTab)}
                >
                  <Text style={[styles.stackLabel, active && styles.segmentTextActive]}>{opt.label}</Text>
                  {active && <AccentRule style={styles.under} />}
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
      style={[styles.segment, compact && styles.segmentCompact, animatedStyle]}
      onPress={() => {
        // A light tick when the choice actually changes — every switch in the app gets it here.
        if (active || disabled) return;
        haptics.tap();
        onPress();
      }}
      disabled={disabled}
      hitSlop={compact ? { top: 4, bottom: 4 } : undefined}
      accessibilityRole="tab"
      accessibilityState={{ selected: active, disabled }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
    >
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
      {filled && <AccentRule style={styles.under} />}
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      padding: PAD,
      marginBottom: 14,
    },
    // Moves with the chosen segment; it draws only the rule, at its foot.
    indicator: {
      position: 'absolute',
      top: PAD,
      bottom: PAD,
      start: PAD,
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingBottom: 4,
    },
    under: { position: 'absolute', bottom: 4, alignSelf: 'center' },
    segment: {
      flex: 1,
      minHeight: 44,
      paddingVertical: 6,
      // Little side padding: the pill is drawn behind the whole segment, and a label such as "Money plan" in the
      // heavier selected weight must stay on one line in a quarter of a 360 dp phone.
      paddingHorizontal: 2,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: FIRST_FILL,
    },
    segmentText: {
      fontSize: 13,
      fontFamily: theme.font.body,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      flexShrink: 1,
    },
    wrapFlush: { marginBottom: 0 },
    segmentCompact: { minHeight: 36, paddingVertical: 4, paddingHorizontal: 3 },
    segmentTextActive: { color: theme.colors.textPrimary, fontFamily: theme.font.bodyMedium },
    stackTrack: {
      padding: PAD,
      gap: 4,
      marginBottom: 14,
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
    stackLabel: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    disabled: { opacity: theme.opacity.disabled },
  })
);
