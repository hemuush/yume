import { View, Pressable, Animated, StyleSheet, type TextStyle } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { plural } from '@/lib/plural';
import { HOME_CARD, SCREEN, homeCard } from './screenStyles';
import { SECTION_TITLE, SECTION_GAP } from '@/constants/textStyles';

import { themedStyles, themedValue } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

/** A boxed block's title. */
export const CARD_TITLE = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.bodyBold,
  fontSize: 15,
  lineHeight: 22,
  letterSpacing: 0,
  textTransform: 'none',
  color: theme.colors.textPrimary,
}));

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Centres the 48-high tap target on the title's 22-high line; the target still reaches above it. Not in the sheet below:
 * `themedStyles` tightens vertical margins, which would leave the link 2 dp under the title's middle.
 */
const SEE_ALL_ON_TITLE = { marginTop: (22 - 48) / 2 };

/**
 * Titled Home block with optional "See all"; `badge` adds a count after the title (Needs you). `heading`
 * replaces the title text (Plans tabs sit there); `right` replaces "See all" (Profile's "+ Account").
 */
export function Section({
  title,
  subtitle,
  badge,
  heading,
  onSeeAll,
  actionLabel = 'See all',
  right,
  first,
  compact,
  card,
  children,
}: {
  title: string;
  /** One quiet line under the title: the block's own total ("₹12,300 still to pay this month"). */
  subtitle?: string;
  badge?: number;
  heading?: React.ReactNode;
  onSeeAll?: () => void;
  actionLabel?: string;
  right?: React.ReactNode;
  /** The first section under a screen's header: it sits the usual 8 below it, not a full section gap. */
  first?: boolean;
  /** Denser spacing for overview screens; retains full-size actions. */
  compact?: boolean;
  /** Home's boxed block: a plain title in sentence case inside the box; the page sets the gap above it. */
  card?: boolean;
  children: React.ReactNode;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const stacked = useStacked() && (onSeeAll != null || right != null);
  return (
    <View style={[styles.wrap, compact && { marginTop: 12 }, first && styles.wrapFirst, card && styles.card]}>
      <View
        style={[
          styles.head,
          !!subtitle && !stacked && styles.headTop,
          compact && { marginBottom: 6 },
          card && styles.headCard,
          stacked && styles.headStacked,
        ]}
      >
        {heading ?? (
          <View style={[styles.titleRow, stacked && styles.titleRowStacked]}>
            <View style={styles.titleCol}>
              <Text style={[styles.title, card && styles.titleCard]} accessibilityRole="header">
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
              !!subtitle && !stacked && SEE_ALL_ON_TITLE,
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
    card: { ...homeCard(), marginTop: 0, paddingTop: 14, paddingBottom: 4 },
    headCard: { marginHorizontal: HOME_CARD.pad },
    titleCard: { ...CARD_TITLE },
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
    titleRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    titleRowStacked: { flex: 0, width: '100%' },
    titleCol: { flexShrink: 1, minWidth: 0, gap: 1 },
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
    seeAllText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      textAlign: 'right',
      color: theme.colors.link,
    },
  })
);
