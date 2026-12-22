import { useState, useEffect, useRef } from 'react';
import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { themeInk } from '@/theme/interactionColors';
import { haptics } from '@/lib/haptics';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';

interface Props {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** A smaller switch for a row of a list. */
  small?: boolean;
  /** What the switch turns on: a screen reader reads a switch without it as only "off". */
  accessibilityLabel: string;
}

export function ToggleSwitch({ value, onChange, disabled, small, accessibilityLabel }: Props) {
  const { accent } = useAccent();
  const ink = themeInk(accent);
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

  // Symmetric insets keep the thumb centred in either size and at both ends of the track.
  const knobX = anim.interpolate({ inputRange: [0, 1], outputRange: small ? [0, 16] : [0, 20] });

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptics.tap();
        onChange(!value);
      }}
      disabled={disabled}
      // The track is 22-26dp tall; the slop lifts the touch target to 48dp without changing how it looks.
      hitSlop={{ top: small ? 13 : 11, bottom: small ? 13 : 11, left: 8, right: 8 }}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
    >
      {/* Track colour is driven straight off `value`, not the animation, so
          the switch always shows its true state even if the slide animation
          was skipped (e.g. this screen re-rendered after being off-screen).
          `anim` only slides the knob. */}
      <View
        style={[
          styles.track,
          small && styles.trackSmall,
          {
            backgroundColor: value ? ink : theme.colors.trayTrack,
            borderColor: value ? ink : theme.colors.borderSoft,
          },
          disabled && styles.disabled,
        ]}
      >
        <Animated.View
          style={[
            styles.knob,
            small && styles.knobSmall,
            {
              backgroundColor: value ? theme.colors.surface : theme.colors.textMuted,
              transform: [{ translateX: knobX }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    track: {
      width: 46,
      height: 26,
      borderRadius: 13,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      justifyContent: 'center',
    },
    trackSmall: { width: 38, height: 22, borderRadius: 11 },
    knobSmall: { width: 16, height: 16, borderRadius: 8, top: 3, left: 3 },
    knob: {
      position: 'absolute',
      top: 4,
      left: 4,
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: theme.colors.action,
    },
    disabled: { opacity: theme.opacity.disabled },
  })
);
