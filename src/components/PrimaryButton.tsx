import Feather from '@expo/vector-icons/Feather';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  View,
  PressableProps,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { MAX_FONT_SCALE } from '@/components/Text';
import ReanimatedAnimated, { FadeIn } from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { useUiScale } from '@/lib/uiScale';
import { DURATIONS } from '@/lib/motionTimings';
import { MOTION } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';

import { useSheetSurface } from './SheetSurface';
import { useAccent } from '@/theme/AccentContext';
import { interactionColors } from '@/theme/interactionColors';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const HIT_SLOP = { top: 3, bottom: 3 };
const HIT_SLOP_COMPACT = { top: 9, bottom: 9, left: 4, right: 4 };

interface Props extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  title: string;
  variant?: 'primary' | 'secondary' | 'danger';
  /**
   * Shows a checkmark in place of the title, for buttons that finish something (Pay, Save, Restore).
   * The caller owns timing: flip it true after the action succeeds, hold ~300-400ms, then close/navigate.
   */
  done?: boolean;
  /** Keeps the label readable, announces progress and blocks repeated taps. */
  loading?: boolean;
  doneLabel?: string;
  /** A smaller pill for a button that sits inside a row (a Restore beside a backup). */
  compact?: boolean;
  /** A small icon before the title (Add's ✓ on Save). Hidden while `done` shows its own tick. */
  icon?: React.ComponentProps<typeof Feather>['name'];
  /** The label's colour, for a button whose `style` gives it a fill of its own. */
  textColor?: string;
}

/**
 * The one button in the app. Primary is a deep pill derived from the user's theme;
 * secondary is a quiet cream pill with a hairline; danger is the red one a confirm dialog uses for Delete.
 */
export function PrimaryButton({
  title,
  variant = 'primary',
  style,
  disabled,
  loading = false,
  done,
  doneLabel = 'Done',
  compact,
  icon,
  textColor,
  accessibilityState,
  onPressIn: callerPressIn,
  onPressOut: callerPressOut,
  ...rest
}: Props) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const uiScale = useUiScale();
  // In a sheet the main action is Home's coral, the same as Expense on Home.
  const inSheet = useSheetSurface();
  const { accent } = useAccent();
  const colors = interactionColors(accent);
  const reduceMotion = useReduceMotion();
  // Fires once as the checkmark comes in; every Pay/Save/Restore confirm funnels through `done`,
  // so none needs its own haptic.
  useEffect(() => {
    if (done) haptics.confirm();
  }, [done]);
  const unavailable = !!disabled || loading || !!done;
  const secondary = variant === 'secondary';
  const variantStyle = styles[variant];
  const foreground = textColor
    ? textColor
    : secondary
      ? theme.colors.textPrimary
      : variant === 'danger'
        ? theme.colors.surface
        : variant === 'primary' && inSheet
          ? theme.colors.onCoral
          : theme.colors.onInk;
  return (
    <AnimatedPressable
      disabled={unavailable}
      onPressIn={(event) => {
        if (unavailable) return;
        onPressIn();
        callerPressIn?.(event);
      }}
      onPressOut={(event) => {
        onPressOut();
        callerPressOut?.(event);
      }}
      style={[
        styles.base,
        compact && styles.baseCompact,
        // Padding follows the font size at half rate; the default (1) leaves the designed 12 / 7.
        { paddingVertical: Math.round((compact ? 7 : 12) * uiScale) },
        variantStyle,
        variant === 'primary' && { backgroundColor: inSheet ? theme.colors.coral : colors.ink },
        (icon || loading) && !done && styles.withIcon,
        animatedStyle,
        // After the press feedback: that writes opacity too (0.92 to 1), and written later it would win and
        // leave a disabled button looking as live as an enabled one.
        unavailable && !loading && !done && styles.disabled,
        style,
      ]}
      accessibilityRole="button"
      accessibilityState={{
        ...accessibilityState,
        ...(loading ? { busy: true } : {}),
        disabled: unavailable,
      }}
      // Both variants have a 48dp minimum height; slop gives tightly spaced controls extra reach.
      hitSlop={compact ? HIT_SLOP_COMPACT : HIT_SLOP}
      {...rest}
    >
      {/* Only success feedback fades in. Ordinary labels and busy states stay static. */}
      {!done && (loading || icon) && (
        <View
          style={styles.leading}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {loading ? (
            <ActivityIndicator size="small" color={foreground} />
          ) : (
            <Feather name={icon} size={compact ? 14 : 17} color={foreground} />
          )}
        </View>
      )}
      <ReanimatedAnimated.Text
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        key={done ? 'done' : 'label'}
        entering={done && !reduceMotion ? FadeIn.duration(DURATIONS.quick).easing(MOTION.ease) : undefined}
        style={[styles.text, compact && styles.textCompact, { color: foreground }]}
      >
        {done ? `✓ ${doneLabel}` : title}
      </ReanimatedAnimated.Text>
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    base: {
      borderRadius: theme.radius.lg,
      paddingVertical: 12,
      paddingHorizontal: 18,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
    },
    baseCompact: { paddingVertical: 8, paddingHorizontal: 14 },
    withIcon: { flexDirection: 'row', gap: 8 },
    leading: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
    textCompact: { fontFamily: theme.font.bodyMedium, fontSize: 13 },
    primary: { backgroundColor: theme.colors.action },
    danger: { backgroundColor: theme.colors.expenseText },
    secondary: {
      backgroundColor: theme.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
    },
    text: { fontFamily: theme.font.bodyMedium, fontSize: 15, textAlign: 'center', flexShrink: 1 },
    disabled: { opacity: theme.opacity.disabled },
  })
);
