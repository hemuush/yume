import { useState } from 'react';
import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { Collapsible } from '@/components/Collapsible';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { usePressScale } from '@/hooks/usePressScale';
import { screenStyles as h } from '@/components/screenStyles';
import { HOME_MARK } from './homeRow';
import type { NeedsYouItem } from './needsYou';
import { NEEDS_TONE } from './needsTone';
import { useStacked } from '@/hooks/useStacked';
import { withPressedTint } from '@/lib/pressed';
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
 * One Needs you item on the bell's screen, a row on the page: its line icon coloured by how urgent it is,
 * title and line, amount, then a button saying what it does. "…" opens Later (a backup reminder) and Dismiss
 * under the row. Without `onDismiss` (an item already dismissed) the button is "Show again" instead.
 * `featured` is the most urgent item, under the screen's figure: a "Do first" line and the same button.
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
    <View style={divider && styles.divider}>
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
              <View style={styles.cta}>
                <Text style={styles.ctaText}>{item.verb ?? ACTION_VERB[item.action]}</Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.iconWrap}>
                <Feather name={icon} size={20} color={tone.color} />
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
                  <View style={styles.cta}>
                    <Text style={styles.ctaText}>{item.verb ?? ACTION_VERB[item.action]}</Text>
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
    // The "…" mark, not its 44 dp target, ends on the page's gutter.
    rowShell: { flexDirection: 'row', alignItems: 'center', marginRight: -12 },
    // Padding said again: `h.row` is already the compact one, and this sheet would tighten it a second time.
    row: { ...h.row, flex: 1, minWidth: 0, paddingVertical: 8, paddingRight: 0, flexWrap: 'wrap', gap: 12 },
    trailing: {
      marginLeft: 'auto',
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'flex-end',
      maxWidth: '55%',
      gap: 10,
    },
    divider: h.divider,
    iconWrap: { width: HOME_MARK, alignItems: 'center' },
    mid: h.mid,
    // Large text: the name keeps a readable width, and the amount and button go under it when they no longer fit beside.
    midStacked: { minWidth: 140 },
    title: h.title,
    sub: h.sub,
    subUrgent: { color: theme.colors.expenseText },
    amount: h.amount,
    // What tapping the row does, as the app's outlined row button.
    cta: {
      minHeight: 36,
      minWidth: 64,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 13,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    ctaText: { fontFamily: theme.font.bodyBold, fontSize: 13, lineHeight: 18, color: theme.colors.link },
    featuredRow: { flexWrap: 'nowrap', gap: 12 },
    // Large text: the button goes under the words instead of squeezing them.
    featuredStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    featuredMidStacked: { flex: 0 },
    featuredMenu: { paddingLeft: 0 },
    doFirst: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      lineHeight: 16,
      letterSpacing: 1.6,
      textTransform: 'uppercase',
      color: theme.colors.expenseText,
    },
    featuredAmount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    more: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    menu: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingLeft: HOME_MARK + 12,
      paddingBottom: 10,
      paddingRight: 12,
    },
    ghost: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    ghostText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
  })
);
