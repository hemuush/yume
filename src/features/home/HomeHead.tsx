import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { useStacked } from '@/hooks/useStacked';
import { themedValue } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A heading on Home: the block's name, and at the end of its line the block's own total, which leads to all of it. */
export function HomeHead({
  title,
  action,
  onPress,
}: {
  title: string;
  /** What the link says: a total in a few words ("₹1,72,530 in hand"), or "See all". */
  action: string;
  onPress: () => void;
}) {
  const stacked = useStacked();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <View style={[styles.head, stacked && styles.headStacked]}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <AnimatedPressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${action}, ${title}`}
        style={[styles.all, !stacked && styles.allInline, animatedStyle]}
      >
        <Text style={styles.allText}>{action}</Text>
        <Feather name="arrow-right" size={14} color={theme.colors.action} />
      </AnimatedPressable>
    </View>
  );
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    head: {
      minHeight: 22,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      marginHorizontal: SCREEN.gutter,
    },
    headStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 22,
      letterSpacing: -0.2,
      color: theme.colors.textPrimary,
    },
    all: { flexShrink: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5 },
    // The tap area reaches past the slim line on both sides without making the heading taller.
    allInline: { marginVertical: -13 },
    allText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.action,
      fontVariant: ['tabular-nums'],
    },
  })
);
