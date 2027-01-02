import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** One of the things that can go in the sheet, as half a row: what it is, what that holds, and a tick while it is in. */
export function ChoiceChip({
  title,
  hint,
  value,
  onChange,
  disabled,
  wide,
}: {
  title: string;
  hint: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** A whole row to itself, on a narrow screen or at large text sizes. */
  wide: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.97);
  return (
    <AnimatedPressable
      style={[styles.chip, wide && styles.wide, disabled && styles.disabled, animatedStyle]}
      onPress={() => {
        haptics.tap();
        onChange(!value);
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled: !!disabled }}
    >
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <View style={[styles.mark, value && styles.markOn]}>
        {value && <Feather name="check" size={14} color={theme.colors.onPicked} />}
      </View>
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chip: {
      flexBasis: '47%',
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 8,
      minHeight: 56,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: theme.radius.xl2,
      backgroundColor: theme.colors.surface,
    },
    wide: { flexBasis: '100%' },
    disabled: { opacity: theme.opacity.disabled },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textPrimary,
    },
    hint: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textMuted },
    mark: {
      width: 22,
      height: 22,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: theme.colors.controlOff,
    },
    markOn: { borderColor: theme.colors.picked, backgroundColor: theme.colors.picked },
  })
);
