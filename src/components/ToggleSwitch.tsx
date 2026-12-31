import { useState, useEffect, useRef } from 'react';
import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';

interface Props {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** For a row of a list; every switch is this size now. */
  small?: boolean;
  /** What the switch turns on: a screen reader reads a switch without it as only "off". */
  accessibilityLabel: string;
}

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

  const knobX = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 12] });

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptics.tap();
        onChange(!value);
      }}
      disabled={disabled}
      // The track is 20dp tall; the slop lifts the touch target to 48dp without changing how it looks.
      hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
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
              backgroundColor: value ? theme.colors.background : theme.colors.textSecondary,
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
    // An outline while off, filled while on.
    track: {
      width: 32,
      height: 20,
      borderRadius: 10,
      borderWidth: 1.2,
      borderColor: theme.colors.textSecondary,
      justifyContent: 'center',
    },
    trackOn: { backgroundColor: theme.colors.today, borderColor: theme.colors.today },
    knob: { position: 'absolute', left: 2.8, width: 12, height: 12, borderRadius: 6 },
    disabled: { opacity: theme.opacity.disabled },
  })
);
