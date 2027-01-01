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
import { pickStyles } from './pickStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { FIRST_FILL } from '@/lib/color';
import { haptics } from '@/lib/haptics';
import { MOTION } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { withPressed } from '@/lib/pressed';

const glide = LinearTransition.duration(MOTION.tabSwitch)
  .easing(MOTION.ease)
  .reduceMotion(ReduceMotion.System);

/** The options are drawn lower than a finger needs; this is the reach above and below them. */
const SLOP = { top: 5, bottom: 5 } as const;

/** A single choice among named values, drawn like `SegmentedControl`. Measure the real targets so short and long labels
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
  onTile = false,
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
  /** The row stands on a white tile, not on the page. */
  onTile?: boolean;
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
      style={[
        pickStyles.track,
        onTile && pickStyles.trackOnTile,
        wrap && pickStyles.trackTall,
        s.track,
        wrap && s.wrap,
        style,
        disabled && s.disabled,
      ]}
    >
      {target && (
        <Animated.View
          key={revision}
          pointerEvents="none"
          layout={reduce ? undefined : glide}
          style={[
            pickStyles.picked,
            {
              position: 'absolute',
              // Measured from the physical left, while a `left` style is mirrored right-to-left.
              [I18nManager.isRTL ? 'right' : 'left']: target.x,
              top: target.y,
              width: target.width,
              height: target.height,
            },
          ]}
        />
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
            hitSlop={wrap ? undefined : SLOP}
            style={withPressed([
              s.option,
              wrap && s.optionWrapped,
              intrinsic ? s.intrinsic : s.equal,
              fill && s.fill,
              // Its own pill until the row has been measured, and always when it wraps.
              !target && active && pickStyles.picked,
            ])}
          >
            <Text style={[pickStyles.word, active && pickStyles.wordPicked]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    track: { flexDirection: 'row', padding: 3, gap: 2 },
    wrap: { flexWrap: 'wrap' },
    option: {
      minHeight: 38,
      borderRadius: theme.radius.pill,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: FIRST_FILL,
    },
    optionWrapped: { minHeight: 44 },
    equal: { flex: 1, minWidth: 0, paddingHorizontal: 3 },
    intrinsic: { paddingHorizontal: 14 },
    fill: { flexGrow: 1 },
    disabled: { opacity: theme.opacity.disabled },
  })
);
