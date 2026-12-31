import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { softTint } from '@/components/softTint';
import { categoryTone } from '@/lib/categoryTone';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const HIT_SLOP = { top: 9, bottom: 9, left: 4, right: 4 };

interface Props {
  label: string;
  active: boolean;
  onPress: () => void;
  /** When set, the active chip tints to this colour (used for category chips). */
  activeBorderColor?: string;
  /** A small round icon before the label (a category's or an account's). */
  icon?: string;
  /** The icon disc's colour; defaults to a pale wash of `activeBorderColor`. */
  iconColor?: string;
  /** A "›" after the label: tapping opens more (a category's subcategories). */
  more?: boolean;
  /** Expansion state for a chip that opens a group. */
  expanded?: boolean;
  /** Fills the cell it sits in, with its label centred: the chips of an even grid. */
  fill?: boolean;
}

// The selectable pill used for account/category/type pickers across every
// "Add ___" modal — one accent-aware component instead of four copy-pastes.
export function Chip({
  label,
  active,
  onPress,
  activeBorderColor,
  icon,
  iconColor,
  more,
  expanded,
  fill = false,
}: Props) {
  const tinted = active && activeBorderColor;
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.94);
  return (
    <AnimatedPressable
      style={[
        styles.chip,
        icon && styles.chipWithIcon,
        // Chosen: filled with ink. A category's chip takes a faint tint of its own colour instead.
        active && !tinted && { backgroundColor: theme.colors.ink, borderColor: theme.colors.ink },
        tinted && { backgroundColor: softTint(activeBorderColor, 0.1), borderColor: activeBorderColor },
        fill && styles.fill,
        animatedStyle,
      ]}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      // The arrow after the label is drawn as text; `expanded` already says what it means.
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? { selected: active } : { selected: active, expanded }}
      // The pill is ~30dp tall; the slop lifts the touch target to 48dp without changing how it looks.
      hitSlop={HIT_SLOP}
    >
      {icon && (
        <View style={[styles.iconDisc, !!iconColor && { backgroundColor: iconColor }]}>
          <CategoryGlyph
            name={icon}
            size={15}
            color={
              iconColor
                ? theme.colors.onFlat
                : active && !tinted
                  ? theme.colors.background
                  : (categoryTone(activeBorderColor)?.glyph ?? theme.colors.ink)
            }
          />
        </View>
      )}
      <Text style={[styles.text, active && styles.textActive, active && !tinted && styles.textOnInk]}>
        {label}
        {more ? (expanded ? ' ⌄' : ' ›') : ''}
      </Text>
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      maxWidth: '100%',
      alignItems: 'center',
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    fill: { justifyContent: 'center', paddingHorizontal: 4 },
    chipWithIcon: { paddingLeft: 4, paddingVertical: 4 },
    iconDisc: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    text: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      fontFamily: theme.font.body,
      flexShrink: 1,
    },
    textActive: { color: theme.colors.textPrimary, fontFamily: theme.font.bodyMedium },
    textOnInk: { color: theme.colors.background },
  })
);
