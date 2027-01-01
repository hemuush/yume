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
 * The one button in the app. Primary is the coral pill; secondary is a white one, or a pale sky one inside a row
 * (`compact`), which often stands on white; danger is a pale red one, as a confirm dialog's Delete.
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
      ? compact
        ? theme.colors.link
        : theme.colors.textPrimary
      : variant === 'danger'
        ? theme.colors.expenseText
        : theme.colors.onCoral;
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
        secondary && compact && styles.secondaryCompact,
        (icon || loading) && !done && styles.withIcon,
        animatedStyle,
        // Dimmed only when it can't be used: a button that is working or done keeps its full colour.
        unavailable && !loading && !done && styles.disabled,
        style,
      ]}
      accessibilityRole="button"
      accessibilityState={{
        ...accessibilityState,
        ...(loading ? { busy: true } : {}),
        disabled: unavailable,
      }}
      // The full button is 48 dp tall and the compact one 36; slop takes both past the touch target.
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
      borderRadius: theme.radius.pill,
      paddingHorizontal: 18,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
    },
    // As tall as every other small pill (see `screenStyles.pill`); its touch area reaches past it.
    baseCompact: { minHeight: 36, paddingHorizontal: 14 },
    withIcon: { flexDirection: 'row', gap: 8 },
    leading: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
    textCompact: { fontFamily: theme.font.bodyMedium, fontSize: 13 },
    primary: { backgroundColor: theme.colors.coral },
    danger: { backgroundColor: theme.colors.expenseTint },
    secondary: { backgroundColor: theme.colors.surface },
    secondaryCompact: { backgroundColor: theme.colors.primaryTint },
    text: { fontFamily: theme.font.bodyBold, fontSize: 15, textAlign: 'center', flexShrink: 1 },
    disabled: { opacity: theme.opacity.disabled },
  })
);
