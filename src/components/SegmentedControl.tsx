import { useEffect, useRef, useState } from 'react';
import { View, Pressable, Animated, StyleSheet, LayoutChangeEvent, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FIRST_FILL } from '@/lib/color';
import { haptics } from '@/lib/haptics';
import { usePressScale } from '@/hooks/usePressScale';
import { withPressedTint } from '@/lib/pressed';
import { tooTight } from '@/lib/tooTight';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';

import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The track's inner padding, which the pill sits inside. */
const PAD = 4;

interface Props<T extends string> {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  /** On a coloured band (Add's sky header): a see-through track and an ink pill. */
  onBand?: boolean;
  ledgerStyle?: boolean;
  disabled?: boolean;
  /** A smaller switch inside a card's heading row: 32 tall, with the touch area kept at 44. */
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
  const stacked = props.stacked ?? (!props.compact && tooTight(props.options, width, fontScale));
  return stacked ? <StackedSwitch {...props} /> : <PillSwitch {...props} />;
}

function PillSwitch<T extends string>({
  options,
  value,
  onChange,
  onBand,
  ledgerStyle = false,
  disabled = false,
  compact = false,
}: Props<T>) {
  const reduce = useReduceMotion();
  // The track's inner width; each segment's share is worked out per render, so
  // a switch whose options change (Add in edit mode) still sizes its pill right.
  const [innerWidth, setInnerWidth] = useState(0);
  const segWidth = options.length > 0 ? innerWidth / options.length : 0;
  const pillColor = theme.colors.pill;
  const [x] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  useEffect(() => {
    x.stopAnimation();
    if (segWidth === 0) return;
    const to = index * segWidth;
    // The first placement (and reduce motion) lands straight on the choice.
    if (!placed.current || reduce) {
      placed.current = true;
      x.setValue(to);
      return;
    }
    Animated.timing(x, {
      toValue: to,
      duration: DURATIONS.quick,
      easing: EASE_OUT,
      useNativeDriver: true,
    }).start();
    return () => x.stopAnimation();
  }, [index, segWidth, reduce, x]);

  const onLayout = (e: LayoutChangeEvent) => {
    setInnerWidth(Math.max(0, e.nativeEvent.layout.width - PAD * 2));
  };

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
      {segWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            { backgroundColor: pillColor },
            { width: segWidth, transform: [{ translateX: x }] },
          ]}
        />
      )}
      {options.map((opt) => (
        <Segment
          key={opt.value}
          active={opt.value === value}
          fallbackInk={segWidth <= 0 ? pillColor : undefined}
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
}: Props<T>) {
  const { accent } = useAccent();
  return (
    <View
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
                      backgroundColor: ledgerStyle ? theme.colors.home.selected : theme.colors.surface,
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
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.95);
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
      hitSlop={compact ? { top: 6, bottom: 6 } : undefined}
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
      left: PAD,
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
    segmentCompact: { minHeight: 32, paddingVertical: 4, paddingHorizontal: 12 },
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
