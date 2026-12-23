import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { useStacked } from '@/hooks/useStacked';
import { themedValue } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A heading on Home: the block's name, its own total beside it, and the way to all of it, on one slim line. */
export function HomeHead({
  title,
  detail,
  onSeeAll,
  actionLabel,
}: {
  title: string;
  /** The block's total in a few words ("₹11,181 to pay"). */
  detail?: string;
  onSeeAll?: () => void;
  /** What the link says to a screen reader, before the title. */
  actionLabel?: string;
}) {
  const stacked = useStacked();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <View style={styles.head}>
      <View style={[styles.names, stacked && styles.namesStacked]}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {detail ? (
          <Text style={styles.detail} numberOfLines={stacked ? undefined : 1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {onSeeAll && (
        <AnimatedPressable
          onPress={onSeeAll}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          hitSlop={{ top: 14, bottom: 6, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel ?? 'See all'}, ${title}`}
          style={[styles.all, animatedStyle]}
        >
          <Text style={styles.allText}>See all</Text>
          <Feather name="arrow-right" size={13} color={theme.colors.link} />
        </AnimatedPressable>
      )}
    </View>
  );
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 10,
      marginBottom: 2,
      marginHorizontal: SCREEN.gutter + 2,
    },
    names: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 7 },
    namesStacked: { flexDirection: 'column', gap: 0 },
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 17,
      color: theme.colors.home.secondaryText,
    },
    detail: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    // Slim to the eye; the touch area reaches past it on every side.
    all: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 4 },
    allText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
