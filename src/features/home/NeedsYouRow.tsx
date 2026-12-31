import { useState } from 'react';
import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { Collapsible } from '@/components/Collapsible';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { usePressScale } from '@/hooks/usePressScale';
import { screenStyles as h, SCREEN } from '@/components/screenStyles';
import type { NeedsYouItem } from './needsYou';
import { NEEDS_TONE } from './needsTone';
import { useStacked } from '@/hooks/useStacked';
import { withPressedTint } from '@/lib/pressed';
import { softTint } from '@/components/softTint';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const ACTION_ICON: Partial<Record<NeedsYouItem['action'], React.ComponentProps<typeof Feather>['name']>> = {
  shortfall: 'alert-circle',
  loans: 'calendar',
  backup: 'folder',
  reports: 'trending-up',
  tidy: 'check-square',
  recurring: 'repeat',
  record: 'repeat',
  payCard: 'credit-card',
};

/** The one word on the row's button: what tapping it does. */
const ACTION_VERB: Record<NeedsYouItem['action'], string> = {
  shortfall: 'Review',
  loans: 'Pay',
  payCard: 'Pay',
  budgets: 'Open',
  backup: 'Set up',
  tidy: 'Review',
  recurring: 'Set up',
  record: 'Review',
  reports: 'See why',
};

/**
 * One Needs you item on the bell's screen, in a flat card: its icon in a circle tinted by how urgent it is,
 * title and line, amount, then a button saying what it does. "…" opens Later (a backup reminder) and Dismiss
 * under the row. Without `onDismiss` (an item already dismissed) the button is "Show again" instead.
 * `featured` is the most urgent item, set inside the screen's top card: a "Do first" line and a large button.
 */
export function NeedsYouRow({
  item,
  divider,
  onPress,
  onSnooze,
  onDismiss,
  dismissLabel = 'Dismiss',
  featured = false,
}: {
  item: NeedsYouItem;
  divider: boolean;
  onPress: () => void;
  onSnooze: () => void;
  onDismiss?: () => void;
  /** The dismiss action's spoken label — "Show again" on an already-dismissed row. */
  dismissLabel?: string;
  featured?: boolean;
}) {
  const { accent } = useAccent();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.98);
  const stacked = useStacked();
  const [menu, setMenu] = useState(false);
  const [warm, setWarm] = useState(false);
  const money = item.action === 'shortfall' ? formatMoneyExact : formatMoney;
  const tone = NEEDS_TONE[item.tone];
  const icon = ACTION_ICON[item.action] ?? tone.icon;
  const restoring = dismissLabel !== 'Dismiss';
  return (
    <View style={[divider && styles.divider, featured && styles.featured]}>
      <View style={styles.rowShell}>
        <AnimatedPressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}, ${item.detail}${item.amountMinor != null ? `, ${money(item.amountMinor, item.currency)}` : ''}`}
          accessibilityHint={restoring ? undefined : (item.verb ?? ACTION_VERB[item.action])}
          style={[
            styles.row,
            featured && styles.featuredRow,
            featured && stacked && styles.featuredStacked,
            animatedStyle,
          ]}
        >
          {featured ? (
            <>
              <View style={[styles.mid, stacked && styles.featuredMidStacked]}>
                <Text style={styles.doFirst}>{`Do first · ${item.detail}`}</Text>
                <Text style={styles.title}>{item.title}</Text>
                {item.amountMinor != null && (
                  <Text style={styles.featuredAmount}>{money(item.amountMinor, item.currency)}</Text>
                )}
              </View>
              <View style={styles.bigCta}>
                <Text style={styles.bigCtaText}>{item.verb ?? ACTION_VERB[item.action]}</Text>
              </View>
            </>
          ) : (
            <>
              <View style={[styles.iconWrap, { backgroundColor: softTint(tone.color, 0.16) }]}>
                <Feather name={icon} size={SCREEN.iconGlyph} color={tone.color} />
              </View>
              <View style={[styles.mid, stacked && styles.midStacked]}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={[styles.sub, item.tone === 'urgent' && styles.subUrgent]}>{item.detail}</Text>
              </View>
              <View style={styles.trailing}>
                {item.amountMinor != null && (
                  <Text style={styles.amount}>{money(item.amountMinor, item.currency)}</Text>
                )}
                {!restoring && (
                  <View style={[styles.cta, item.tone === 'urgent' && styles.ctaUrgent]}>
                    <Text style={[styles.ctaText, item.tone === 'urgent' && styles.ctaTextUrgent]}>
                      {item.verb ?? ACTION_VERB[item.action]}
                    </Text>
                  </View>
                )}
              </View>
            </>
          )}
        </AnimatedPressable>
        {restoring ? (
          <Pressable
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel={`${dismissLabel}: ${item.title}`}
            style={withPressedTint(accent, styles.ghost)}
          >
            <Text style={styles.ghostText}>{dismissLabel}</Text>
          </Pressable>
        ) : (
          <Pressable
            onPressIn={() => setWarm(true)}
            onPress={() => {
              haptics.tap();
              setMenu((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: menu }}
            accessibilityLabel={`More for ${item.title}`}
            style={withPressedTint(accent, styles.more)}
          >
            <Feather name="more-horizontal" size={16} color={theme.colors.textSecondary} />
          </Pressable>
        )}
      </View>
      <Collapsible open={menu && !restoring} warm={warm} estimate={100}>
        <View style={[styles.menu, featured && styles.featuredMenu]}>
          {item.snoozable && (
            <Pressable
              onPress={() => {
                setMenu(false);
                onSnooze();
              }}
              accessibilityRole="button"
              accessibilityLabel="Remind me later"
              style={withPressedTint(accent, styles.ghost)}
            >
              <Text style={styles.ghostText}>Later</Text>
            </Pressable>
          )}
          {onDismiss && (
            <Pressable
              onPress={() => {
                setMenu(false);
                onDismiss();
              }}
              accessibilityRole="button"
              accessibilityLabel={`${dismissLabel}: ${item.title}`}
              style={withPressedTint(accent, styles.ghost)}
            >
              <Text style={styles.ghostText}>Dismiss</Text>
            </Pressable>
          )}
        </View>
      </Collapsible>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rowShell: { flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
    // Padding said again: `h.row` is already the compact one, and this sheet would tighten it a second time.
    row: { ...h.row, flex: 1, minWidth: 0, paddingVertical: 8, paddingRight: 0, flexWrap: 'wrap', gap: 8 },
    trailing: { marginLeft: 'auto', alignItems: 'flex-end', maxWidth: '45%', gap: 2 },
    divider: h.divider,
    iconWrap: { ...h.iconTile, borderRadius: SCREEN.iconTile / 2 },
    mid: h.mid,
    // Large text: the name keeps a readable width, and the amount and button go under it when they no longer fit beside.
    midStacked: { minWidth: 140 },
    title: h.title,
    sub: h.sub,
    subUrgent: h.subUrgent,
    amount: h.amount,
    // What tapping the row does, as a small pill: coral for what is urgent, a quiet tint for the rest.
    cta: {
      marginTop: 2,
      paddingHorizontal: 11,
      paddingVertical: 2,
      borderRadius: 12,
      backgroundColor: theme.colors.home.control,
    },
    ctaUrgent: { backgroundColor: theme.colors.coral },
    ctaText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.link },
    ctaTextUrgent: { color: theme.colors.onCoral },
    featured: { borderRadius: theme.radius.xl, backgroundColor: theme.colors.surface },
    featuredRow: { flexWrap: 'nowrap', paddingLeft: 12, gap: 10 },
    // Large text: the button goes under the words instead of squeezing them.
    featuredStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    featuredMidStacked: { flex: 0 },
    featuredMenu: { paddingLeft: 12 },
    doFirst: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      textTransform: 'uppercase',
      color: theme.colors.expenseText,
    },
    featuredAmount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    bigCta: {
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: 22,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.action,
    },
    bigCtaText: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.onInk },
    more: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    menu: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingLeft: 56,
      paddingBottom: 10,
      paddingRight: 12,
    },
    ghost: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: theme.radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.tray,
      boxShadow: `inset 0 0 0 1px ${theme.colors.inkHairline}`,
    },
    ghostText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
  })
);
