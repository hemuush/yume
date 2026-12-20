import { getScheme } from '@/theme/scheme';
import {
  View,
  Pressable,
  Animated,
  StyleSheet,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { Text } from '@/components/Text';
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
  /** On a coloured band (Add's sky header): a see-through track and an ink pill. */
  onBand?: boolean;
  ledgerStyle?: boolean;
  disabled?: boolean;
  /** A smaller switch inside a card's heading row: 36 tall, with the touch area kept at 44. */
  compact?: boolean;
  /**
   * Rows of two plain tabs, so a label is never squeezed into its share of one row. Left out, a switch of three or
   * more choices stacks by itself when its longest word would not fit (see `tooTight`).
   */
  stacked?: boolean;
}

/**
 * A pill switch: one theme-ink pill, measured from the track and moved with the native driver, glides to the
 * tapped choice instead of each segment snapping its own background. Reduce motion: it jumps.
 */
export function SegmentedControl<T extends string>(props: Props<T>) {
  const { width, fontScale } = useWindowDimensions();
  const { width: track, onLayout } = useTabTrack();
  const stacked =
    props.stacked ?? tooTight(props.options, width, fontScale, track ? track - 2 * PAD : undefined);
  const indicator = useTabIndicator(
    stacked ? 0 : track,
    props.options.findIndex((o) => o.value === props.value),
    props.options.length,
    PAD
  );
  if (stacked) return <StackedSwitch {...props} measure={onLayout} />;
  const { options, value, onChange, onBand, compact = false, disabled = false, ledgerStyle = false } = props;
  const pillColor = theme.colors.pill;
  return (
    <View
      style={[
        styles.wrap,
        onBand && styles.wrapBand,
        compact && styles.wrapCompact,
        ledgerStyle && styles.ledgerTrack,
        disabled && styles.disabled,
      ]}
      onLayout={onLayout}
      accessibilityRole="tablist"
    >
      {indicator && (
        <Animated.View
          pointerEvents="none"
          style={[styles.pill, { backgroundColor: pillColor }, indicator]}
        />
      )}
      {options.map((opt) => (
        <Segment
          key={opt.value}
          active={opt.value === value}
          fallbackInk={indicator ? undefined : pillColor}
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
  disabled = false,
  ledgerStyle,
  measure,
}: Props<T> & { measure: (event: LayoutChangeEvent) => void }) {
  const { accent } = useAccent();
  return (
    <View
      onLayout={measure}
      style={[styles.stackTrack, ledgerStyle && styles.ledgerTrack, disabled && styles.disabled]}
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
                  style={withPressedTint(accent, [
                    styles.stackTab,
                    active && {
                      backgroundColor:
                        getScheme() === 'dark'
                          ? theme.colors.pill
                          : ledgerStyle
                            ? theme.colors.home.selected
                            : theme.colors.surface,
                    },
                  ])}
                >
                  <Text style={[styles.stackLabel, active && styles.segmentTextActive]}>{opt.label}</Text>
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
  fallbackInk,
  disabled,
  compact,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  fallbackInk?: string;
  disabled: boolean;
  compact: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.98);
  return (
    <AnimatedPressable
      style={[
        styles.segment,
        compact && styles.segmentCompact,
        active && fallbackInk ? { backgroundColor: fallbackInk } : undefined,
        animatedStyle,
      ]}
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
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surfaceAlt,
      borderRadius: theme.radius.pill,
      padding: PAD,
      marginBottom: 14,
    },
    pill: {
      position: 'absolute',
      top: PAD,
      bottom: PAD,
      start: PAD,
      borderRadius: theme.radius.pill,
      // The chosen segment is a white piece raised from the warm track, with ink text; no elevation (on Android an
      // elevated view draws above its later siblings, over the labels), only a hairline-soft shadow.
      boxShadow: '0px 1px 2px rgba(60,50,20,0.12)',
    },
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
    wrapCompact: { marginBottom: 0, backgroundColor: theme.colors.tray, borderWidth: 0 },
    segmentCompact: { minHeight: 36, paddingVertical: 4, paddingHorizontal: 3 },
    segmentTextActive: { color: theme.colors.textPrimary, fontFamily: theme.font.bodyMedium },
    // On a wallpaper (Add's header): a frosted track and an ink pill.
    wrapBand: {
      marginBottom: 0,
    },
    // Inside Plan and Reports it is the same tray and white pill as everywhere else.
    ledgerTrack: { backgroundColor: theme.colors.surfaceAlt },
    stackTrack: {
      padding: 4,
      gap: 4,
      borderRadius: 24,
      backgroundColor: theme.colors.surfaceAlt,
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
