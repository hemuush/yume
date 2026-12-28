import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useSheetSurface } from './SheetSurface';
import { usePressScale } from '@/hooks/usePressScale';
import { softTint } from '@/components/softTint';
import { useAccent } from '@/theme/AccentContext';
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
  ledgerStyle?: boolean;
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
  ledgerStyle = false,
  fill = false,
}: Props) {
  const tinted = active && activeBorderColor;
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.94);
  const { accent } = useAccent();
  const inSheet = useSheetSurface() && !ledgerStyle;
  return (
    <AnimatedPressable
      style={[
        styles.chip,
        inSheet && styles.sheetChip,
        inSheet && active && !tinted && styles.sheetChipActive,
        icon && styles.chipWithIcon,
        // Chosen: filled with ink, like the picked filter chips on Activity.
        ledgerStyle && styles.ledgerChip,
        ledgerStyle && active && styles.ledgerSelected,
        !ledgerStyle &&
          !inSheet &&
          active &&
          !tinted && { backgroundColor: theme.colors.action, borderColor: theme.colors.action },
        !ledgerStyle &&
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
        <View
          style={[
            styles.iconDisc,
            { backgroundColor: iconColor ?? softTint(activeBorderColor ?? accent, 0.3) },
          ]}
        >
          <CategoryGlyph name={icon} size={13} color={theme.colors.ink} />
        </View>
      )}
      <Text
        style={[
          styles.text,
          ledgerStyle && styles.ledgerText,
          active && styles.textActive,
          active && !tinted && !ledgerStyle && !inSheet && styles.textOnInk,
          active && !tinted && inSheet && styles.sheetChipText,
        ]}
      >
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
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
    fill: { justifyContent: 'center', paddingHorizontal: 4 },
    sheetChip: {
      minHeight: 38,
      paddingHorizontal: 14,
      backgroundColor: theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
    },
    sheetChipActive: { backgroundColor: theme.colors.home.selected, borderColor: theme.colors.home.selected },
    sheetChipText: { color: theme.colors.textPrimary },
    chipWithIcon: { paddingLeft: 4, paddingVertical: 4 },
    ledgerChip: {
      minHeight: 36,
      backgroundColor: theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
    },
    ledgerSelected: { backgroundColor: theme.colors.home.selected, borderColor: theme.colors.home.selected },
    ledgerText: { color: theme.colors.home.secondaryText },
    iconDisc: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    text: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      fontFamily: theme.font.body,
      flexShrink: 1,
    },
    textActive: { color: theme.colors.textPrimary, fontFamily: theme.font.bodyMedium },
    textOnInk: { color: theme.colors.onInk },
  })
);
