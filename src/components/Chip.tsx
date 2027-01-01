import { Animated, Pressable, StyleSheet } from 'react-native';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { categoryTone } from '@/lib/categoryTone';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const HIT_SLOP = { top: 9, bottom: 9, left: 4, right: 4 };

interface Props {
  label: string;
  active: boolean;
  onPress: () => void;
  /** The category's own colour: its line icon is drawn in a deep shade of it. */
  activeBorderColor?: string;
  /** A thin line icon before the label (a category's or an account's). */
  icon?: string;
  /** A "›" after the label: tapping opens more (a category's subcategories). */
  more?: boolean;
  /** Expansion state for a chip that opens a group. */
  expanded?: boolean;
  /** Fills the cell it sits in, with its label centred: the chips of an even grid. */
  fill?: boolean;
  /** On a white tile, where a white pill would not show: it takes the page's own colour. */
  onTile?: boolean;
  /** What is read out where the visible word is short ("All" → "All categories"). */
  accessibilityLabel?: string;
}

// The one selectable pill (accounts, categories, types, filters): white, and in the logo's sky when chosen.
export function Chip({
  label,
  active,
  onPress,
  activeBorderColor,
  icon,
  more,
  expanded,
  fill = false,
  onTile = false,
  accessibilityLabel = label,
}: Props) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.94);
  return (
    <AnimatedPressable
      style={[
        styles.chip,
        onTile && styles.onTile,
        active && styles.chipActive,
        fill && styles.fill,
        animatedStyle,
      ]}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      // The arrow after the label is drawn as text; `expanded` already says what it means.
      accessibilityLabel={accessibilityLabel}
      accessibilityState={expanded === undefined ? { selected: active } : { selected: active, expanded }}
      // The pill is 40dp tall; the slop lifts the touch target past 48dp without changing how it looks.
      hitSlop={HIT_SLOP}
    >
      {icon && (
        <CategoryGlyph
          name={icon}
          size={16}
          color={
            active ? theme.colors.onPicked : (categoryTone(activeBorderColor)?.glyph ?? theme.colors.link)
          }
        />
      )}
      <Text style={[styles.text, active && styles.textActive]}>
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
      backgroundColor: theme.colors.surface,
    },
    onTile: { backgroundColor: theme.colors.background },
    fill: { justifyContent: 'center', paddingHorizontal: 4 },
    chipActive: { backgroundColor: theme.colors.picked },
    // One weight either way, so choosing a chip never changes its width.
    text: {
      fontSize: 13,
      color: theme.colors.textPrimary,
      fontFamily: theme.font.bodyMedium,
      flexShrink: 1,
    },
    textActive: { color: theme.colors.onPicked },
  })
);
