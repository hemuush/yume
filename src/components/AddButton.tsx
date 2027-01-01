import { Animated, Pressable, StyleSheet, PressableProps } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { HEADER } from './headerMetrics';

import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 };

interface Props extends Omit<PressableProps, 'style'> {
  label?: string;
}

// The small header button: words in the link colour on a white pill. "+ Add" on Accounts, Loans, Categories and People,
// "Chat" and "Repeat" on Add.
export function AddButton({ label = '+ Add', disabled, ...rest }: Props) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.btn, animatedStyle, disabled && styles.disabled]}
      accessibilityRole="button"
      // The plus is drawn as text: without this it is read out as "plus Add".
      accessibilityLabel={label.replace(/^\+ /, '')}
      // As tall as the header's discs; the slop lifts the touch target to 52dp without changing how it looks.
      hitSlop={HIT_SLOP}
      {...rest}
    >
      <Text style={styles.text}>{label}</Text>
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    btn: {
      paddingHorizontal: 14,
      minHeight: HEADER.disc,
      justifyContent: 'center',
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
    },
    text: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    disabled: { opacity: theme.opacity.disabled },
  })
);
