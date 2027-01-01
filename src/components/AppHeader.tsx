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

/** The white disc under a header's icon, a little smaller than the target a finger gets. */
export function HeaderDisc() {
  return <View style={styles.disc} pointerEvents="none" />;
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
      style={[styles.iconBtn, size != null && { width: size, height: size }, animatedStyle]}
    >
      <HeaderDisc />
      <Feather name={icon} size={18} color={theme.colors.textPrimary} />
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
    iconBtn: {
      width: HEADER.actionSize,
      height: HEADER.actionSize,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disc: {
      position: 'absolute',
      width: HEADER.disc,
      height: HEADER.disc,
      borderRadius: HEADER.disc / 2,
      backgroundColor: theme.colors.surface,
    },
    countBadge: {
      position: 'absolute',
      top: 0,
      right: -1,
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
      top: 4,
      right: 4,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.coral,
    },
  })
);
