import { useState } from 'react';
import {
  I18nManager,
  View,
  Pressable,
  StyleSheet,
  type LayoutRectangle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { Text } from './Text';
import { AccentRule } from './AccentRule';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { haptics } from '@/lib/haptics';
import { MOTION } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { withPressed } from '@/lib/pressed';

const glide = LinearTransition.duration(MOTION.tabSwitch)
  .easing(MOTION.ease)
  .reduceMotion(ReduceMotion.System);

/** A single choice among named values. Measure the real targets so short and long labels
 * can sit together in a scrolling row without moving any neighbouring buttons. */
export function ChoiceRow<T extends string>({
  options,
  value,
  onChange,
  label,
  style,
  intrinsic = false,
  wrap = false,
  fill = false,
  disabled = false,
  describe,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  style?: StyleProp<ViewStyle>;
  intrinsic?: boolean;
  wrap?: boolean;
  /** Intrinsic options share out any room left in the tray. */
  fill?: boolean;
  disabled?: boolean;
  describe?: (label: string) => string;
}) {
  const reduce = useReduceMotion();
  const [{ bounds, revision }, setBounds] = useState<{
    bounds: Partial<Record<T, LayoutRectangle>>;
    revision: number;
  }>({ bounds: {}, revision: 0 });
  const target = !wrap && bounds[value];
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[s.track, wrap && s.wrap, style, disabled && s.disabled]}
    >
      {target && (
        <Animated.View
          key={revision}
          pointerEvents="none"
          layout={reduce ? undefined : glide}
          style={[
            s.selected,
            {
              position: 'absolute',
              // Measured from the physical left, while a `left` style is mirrored right-to-left.
              [I18nManager.isRTL ? 'right' : 'left']: target.x,
              top: target.y,
              width: target.width,
              height: target.height,
            },
          ]}
        >
          <AccentRule />
        </Animated.View>
      )}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={describe?.(option.label) ?? option.label}
            accessibilityState={{ selected: active, checked: active, disabled }}
            disabled={disabled}
            onLayout={
              wrap
                ? undefined
                : (event) => {
                    const box = event.nativeEvent.layout;
                    setBounds((current) => {
                      const old = current.bounds[option.value];
                      if (
                        old &&
                        old.x === box.x &&
                        old.y === box.y &&
                        old.width === box.width &&
                        old.height === box.height
                      )
                        return current;
                      // Resize in place. Only selection changes should glide.
                      return {
                        bounds: { ...current.bounds, [option.value]: box },
                        revision: current.revision + 1,
                      };
                    });
                  }
            }
            onPress={() => {
              if (active || disabled) return;
              haptics.tap();
              onChange(option.value);
            }}
            style={withPressed([s.option, intrinsic ? s.intrinsic : s.equal, fill && s.fill])}
          >
            <Text style={[s.text, active && s.active]}>{option.label}</Text>
            {!target && active && <AccentRule style={s.under} />}
          </Pressable>
        );
      })}
    </View>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    track: { flexDirection: 'row', padding: 3, gap: 2, borderRadius: theme.radius.pill },
    wrap: { flexWrap: 'wrap' },
    option: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
    equal: { flex: 1, minWidth: 0, paddingHorizontal: 3 },
    intrinsic: { paddingHorizontal: 12 },
    fill: { flexGrow: 1 },
    // Glides to the chosen option and draws only the rule, at its foot.
    selected: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 4 },
    under: { position: 'absolute', bottom: 4, alignSelf: 'center' },
    text: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
    active: { color: theme.colors.textPrimary },
    disabled: { opacity: theme.opacity.disabled },
  })
);
