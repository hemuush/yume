import { useState, useEffect, useRef } from 'react';
import { View, Pressable, Animated, I18nManager, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';

interface Props {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** What the switch turns on: a screen reader reads a switch without it as only "off". */
  accessibilityLabel: string;
}

/** The track, the knob inside it, and how much smaller the knob is while the switch is off. */
const TRACK = { width: 42, height: 24 } as const;
const KNOB = 18;
const EDGE = 1.5;
const TRAVEL = TRACK.width - TRACK.height;
const KNOB_OFF = 0.72;

export function ToggleSwitch({ value, onChange, disabled, accessibilityLabel }: Props) {
  const [anim] = useState(() => new Animated.Value(value ? 1 : 0));
  const previous = useRef(value);
  const reduce = useReduceMotion();

  useEffect(() => {
    // Reduce motion: the knob jumps to its place instead of sliding.
    const changed = previous.current !== value;
    previous.current = value;
    if (reduce) {
      anim.setValue(value ? 1 : 0);
      return;
    }
    if (!changed) return;
    const slide = Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: DURATIONS.quick,
      easing: EASE_OUT,
      useNativeDriver: true,
      isInteraction: false,
    });
    slide.start();
    return () => slide.stop();
  }, [value, anim, reduce]);

  const knobX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, I18nManager.isRTL ? -TRAVEL : TRAVEL],
  });
  const knobSize = anim.interpolate({ inputRange: [0, 1], outputRange: [KNOB_OFF, 1] });

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptics.tap();
        onChange(!value);
      }}
      disabled={disabled}
      // The track is 24dp tall; the slop lifts the touch target to 48dp without changing how it looks.
      hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
    >
      {/* Track colour is driven straight off `value`, not the animation, so
          the switch always shows its true state even if the slide animation
          was skipped (e.g. this screen re-rendered after being off-screen).
          `anim` only slides the knob. */}
      <View style={[styles.track, value && styles.trackOn, disabled && styles.disabled]}>
        <Animated.View
          style={[
            styles.knob,
            {
              backgroundColor: value ? theme.colors.surface : theme.colors.controlOff,
              transform: [{ translateX: knobX }, { scale: knobSize }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // An edge and a small knob while off; filled, with a full white knob, while on.
    track: {
      width: TRACK.width,
      height: TRACK.height,
      borderRadius: TRACK.height / 2,
      borderWidth: EDGE,
      borderColor: theme.colors.controlOff,
      justifyContent: 'center',
    },
    trackOn: { backgroundColor: theme.colors.data, borderColor: theme.colors.data },
    knob: {
      position: 'absolute',
      left: (TRACK.height - KNOB) / 2 - EDGE,
      width: KNOB,
      height: KNOB,
      borderRadius: KNOB / 2,
    },
    disabled: { opacity: theme.opacity.disabled },
  })
);
