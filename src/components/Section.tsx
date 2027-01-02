import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { plural } from '@/lib/plural';
import { SCREEN } from './screenStyles';
import { LINK, SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';

import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Centres the 48-high tap target on the title's 22-high line, which it reaches past without making the heading taller: a
 * section has the same air over its tile with a link as without one. With a line under the title only the top is pulled in.
 * Not in the sheet below: `themedStyles` tightens vertical margins, which would leave the link 2 dp under the title's middle.
 */
const OVER_TITLE = (22 - 48) / 2;
const SEE_ALL_ON_TITLE = { marginTop: OVER_TITLE };
const SEE_ALL_ALONE = { marginVertical: OVER_TITLE };

/**
 * Titled Home block with optional "See all"; `badge` adds a count after the title (Needs you). `heading`
 * replaces the title text (Plans tabs sit there); `right` replaces "See all" (Profile's "+ Account").
 */
export function Section({
  title,
  subtitle,
  subtitleBeside,
  badge,
  heading,
  onSeeAll,
  actionLabel = 'See all',
  right,
  first,
  compact,
  prominent,
  children,
}: {
  title: string;
  /** One quiet line under the title: the block's own total ("₹12,300 still to pay this month"). */
  subtitle?: React.ReactNode;
  /** The line stands on the title's row, and drops under it only when there is no room. */
  subtitleBeside?: boolean;
  badge?: number;
  heading?: React.ReactNode;
  onSeeAll?: () => void;
  actionLabel?: string;
  right?: React.ReactNode;
  /** The first section under a screen's header: it sits the usual 8 below it, not a full section gap. */
  first?: boolean;
  /** Denser spacing for overview screens; retains full-size actions. */
  compact?: boolean;
  /** A page of a few big groups (Profile): more air above each. */
  prominent?: boolean;
  children: React.ReactNode;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const stacked = useStacked() && (onSeeAll != null || right != null);
  return (
    <View
      style={[
        styles.wrap,
        compact && { marginTop: 12 },
        prominent && styles.wrapProminent,
        first && styles.wrapFirst,
      ]}
    >
      <View
        style={[
          styles.head,
          !!subtitle && !subtitleBeside && !stacked && styles.headTop,
          compact && { marginBottom: prominent ? 8 : 6 },
          stacked && styles.headStacked,
          stacked && right != null && styles.headStackedRight,
        ]}
      >
        {heading ?? (
          <View style={[styles.titleRow, stacked && styles.titleRowStacked]}>
            <View style={[styles.titleCol, subtitleBeside && styles.titleBeside]}>
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            {badge != null && badge > 0 && (
              <View accessible accessibilityLabel={plural(badge, 'item')}>
                <Text style={styles.badgeText}>{badge}</Text>
              </View>
            )}
          </View>
        )}
        {right}
        {onSeeAll && (
          <AnimatedPressable
            onPress={onSeeAll}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityLabel={`${actionLabel}, ${title}`}
            style={[
              styles.seeAll,
              !stacked && (subtitle && !subtitleBeside ? SEE_ALL_ON_TITLE : SEE_ALL_ALONE),
              stacked && styles.seeAllStacked,
              animatedStyle,
            ]}
          >
            <Text style={styles.seeAllText}>{actionLabel}</Text>
          </AnimatedPressable>
        )}
      </View>
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: SECTION_GAP.top },
    wrapFirst: { marginTop: theme.layout.screenTopGap },
    wrapProminent: { marginTop: 24 },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: SCREEN.gutter,
      marginBottom: SECTION_GAP.bottom,
      minHeight: 24,
      gap: 8,
    },
    // With a line under the title, "See all" lines up with the title, not the middle of both lines.
    headTop: { alignItems: 'flex-start' },
    headStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
    // A drawn button needs air under the title; "See all" brings its own, being 48 tall around its words.
    headStackedRight: { gap: 8 },
    titleRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    titleRowStacked: { flex: 0, width: '100%' },
    titleCol: { flexShrink: 1, minWidth: 0, gap: 1 },
    titleBeside: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
    title: { ...SECTION_TITLE, flexShrink: 1 },
    subtitle: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    badgeText: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    seeAll: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      minHeight: 48,
      minWidth: 48,
      maxWidth: '50%',
    },
    seeAllStacked: { alignSelf: 'flex-start', justifyContent: 'flex-start', maxWidth: '100%' },
    seeAllText: { ...LINK, flexShrink: 1, textAlign: 'right' },
  })
);
