import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { HEADER } from './headerMetrics';
import { usePrivacy } from '@/theme/PrivacyContext';
import { usePressScale } from '@/hooks/usePressScale';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * One-tap "hide savings & investment amounts" toggle, sharing state with Settings' row. Not in the base
 * header (it crowded the row); Profile and Settings opt in via `right`.
 */
export function HeaderPrivacyToggle() {
  const { hideAmounts, toggleHideAmounts } = usePrivacy();
  return (
    <HeaderIconButton
      icon={hideAmounts ? 'eye-off' : 'eye'}
      onPress={toggleHideAmounts}
      label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
    />
  );
}

export function HeaderIconButton({
  icon,
  onPress,
  label,
  badge,
  count,
  size,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  onPress: () => void;
  label: string;
  badge?: boolean;
  /** A small number in the corner instead of the dot — e.g. how many filters are on. Hidden at 0. */
  count?: number;
  /** A larger round button (Home's header); the default is 44. */
  size?: number;
  /** Kept for headers that once drew a disc behind the icon; the flat look has none. */
  glass?: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.iconBtn,
        size != null && { width: size, height: size, borderRadius: size / 2 },
        animatedStyle,
      ]}
    >
      <Feather name={icon} size={20} color={theme.colors.textPrimary} />
      {count != null && count > 0 ? (
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{count}</Text>
        </View>
      ) : (
        badge && <View style={styles.badge} />
      )}
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // Just the icon on the header, with no disc and no border.
    iconBtn: {
      width: HEADER.actionSize,
      height: HEADER.actionSize,
      borderRadius: HEADER.actionSize / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countBadge: {
      position: 'absolute',
      top: 4,
      right: 3,
      // Grows with the text size instead of clipping a larger count inside a fixed circle.
      minWidth: 17,
      minHeight: 17,
      paddingHorizontal: 4,
      borderRadius: 9,
      backgroundColor: theme.colors.coral,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: { fontFamily: theme.font.bodyBold, fontSize: 11, color: theme.colors.onCoral },
    badge: {
      position: 'absolute',
      top: 8,
      right: 9,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.coral,
    },
  })
);
