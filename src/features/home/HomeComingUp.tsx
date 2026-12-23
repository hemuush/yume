import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useDrawnValue } from '@/hooks/useDrawnValue';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { Text } from '@/components/Text';
import { Collapsible } from '@/components/Collapsible';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { ROW_LAYOUT, ROW_EXIT } from '@/lib/animation';
import { SCREEN } from '@/components/screenStyles';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import type { ExpectedRefund } from '@/db/refundTracking';
import { homeInk } from './homeInk';
import { homeTones } from './homeTones';
import { buildComingUp, type ComingUpItem } from './comingUp';
import type { Upcoming } from './upcomingItems';
import { UpcomingRow } from './UpcomingRow';
import { HomeRefunds } from './HomeRefunds';
import { themedValue } from '@/theme/themedStyles';
import { HomeHead } from './HomeHead';

function PaymentRow({
  entry,
  repeatDate,
}: {
  entry: Extract<ComingUpItem, { kind: 'payment' }>;
  /** The row above is due the same day: its "Due in 10 days" is not said again. */
  repeatDate: boolean;
}) {
  const { item } = entry;
  return (
    <UpcomingRow
      icon={item.icon}
      iconBg={homeTones.spent.fill}
      iconColor={item.iconColor}
      title={item.title}
      subtitle={repeatDate ? '' : item.subtitle}
      amountMinor={item.amountMinor}
      sign={item.sign}
      onPress={() =>
        item.urgent && item.ruleId
          ? router.push({
              pathname: '/recurring',
              params: { tab: 'upcoming', upcoming: item.sortDate, rule: item.ruleId },
            })
          : router.push(item.route)
      }
      urgent={item.urgent}
      soon={item.pinned && !item.urgent}
      date={item.sortDate}
      dueDate={item.sortDate}
      actionLabel={item.pinned && item.payable ? 'Pay' : item.urgent ? 'Review' : undefined}
      highlight={item.pinned}
      payInline
    />
  );
}

function sameDayAsPrev(list: ComingUpItem[], i: number) {
  const prev = list[i - 1];
  const cur = list[i];
  return (
    !!prev && prev.kind === 'payment' && cur.kind === 'payment' && prev.item.sortDate === cur.item.sortDate
  );
}

/**
 * Home's Upcoming: only the payments due in the next 10 days (and any overdue), the most pressing first. Closed, it
 * shows the first and says what else follows; "+N more" opens the rest in place and "Show less" folds them again.
 * Budgets and goals have their own screens. Pending refunds sit under the payments.
 */
export function HomeComingUp({
  upcoming,
  today,
  onSeeAll,
  refunds = [],
  refundError = false,
  openingRefund,
  onOpenRefund,
  onRetryRefunds,
  stillToPayMinor = 0,
  loadFailed = false,
  onRetry,
}: {
  upcoming: Upcoming;
  today: string;
  onSeeAll: () => void;
  refunds?: ExpectedRefund[];
  refundError?: boolean;
  openingRefund?: string | null;
  onOpenRefund?: (transactionId: string) => void;
  onRetryRefunds?: () => void;
  /** Unpaid EMIs and bills left this month: the heading's summary line (0 = nothing said). */
  stillToPayMinor?: number;
  loadFailed?: boolean;
  onRetry?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const items = buildComingUp({ upcoming, today });
  const [first, ...rest] = items;
  const preview = rest
    .slice(0, 2)
    .map((entry) => entry.item.title)
    .join(', ');
  const showRefunds = refunds.length > 0 || refundError;
  return (
    <View style={styles.section}>
      <HomeHead
        title="Upcoming"
        detail={stillToPayMinor > 0 ? `${formatMoney(stillToPayMinor)} to pay` : undefined}
        onSeeAll={onSeeAll}
        actionLabel="View scheduled"
      />
      <View style={styles.sectionContent}>
        {loadFailed && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry loading upcoming items"
            onPress={onRetry}
            style={withPressed(styles.retry)}
          >
            <Text style={styles.retryText}>Some upcoming items couldn’t load. Retry</Text>
          </Pressable>
        )}
        {/* No layout animation on the card: the panels in it animate their own height, frame by frame. */}
        <View style={styles.card}>
          {first ? (
            <Animated.View key={first.key} exiting={ROW_EXIT} layout={ROW_LAYOUT}>
              {first.kind === 'payment' && <PaymentRow entry={first} repeatDate={false} />}
            </Animated.View>
          ) : loadFailed ? null : (
            <Pressable
              onPress={onSeeAll}
              accessibilityRole="button"
              accessibilityLabel="Nothing due in the next 10 days. Open Scheduled"
              style={withPressed(styles.empty)}
            >
              <View style={styles.emptyIconBadge}>
                <Feather name="check-circle" size={18} color={theme.colors.incomeText} />
              </View>
              <View style={styles.copy}>
                <Text style={styles.emptyTitle}>Nothing due in the next 10 days</Text>
              </View>
              <Feather
                name="chevron-right"
                size={15}
                color={theme.colors.textMuted}
                style={styles.emptyChevron}
              />
            </Pressable>
          )}
          <Collapsible open={open && rest.length > 0}>
            {() =>
              rest.map((entry, i) => (
                <View key={entry.key}>
                  {i > 0 && <View style={styles.listDivider} />}
                  {entry.kind === 'payment' && (
                    <PaymentRow entry={entry} repeatDate={sameDayAsPrev(items, i + 1)} />
                  )}
                </View>
              ))
            }
          </Collapsible>
          {rest.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? 'Show less' : `${rest.length} more coming up. Show them`}
              accessibilityHint={open ? undefined : preview}
              accessibilityState={{ expanded: open }}
              onPress={() => {
                haptics.tap();
                setOpen(!open);
              }}
              style={withPressed([styles.more, open && styles.moreOpen])}
            >
              {!open && (
                <View style={styles.moreCount}>
                  <Text style={styles.moreCountText}>{`+${rest.length}`}</Text>
                </View>
              )}
              <Text style={styles.moreText} numberOfLines={1}>
                {open ? 'Show less' : preview || 'More payments'}
              </Text>
              <Chevron up={open} />
            </Pressable>
          )}
          {showRefunds && (
            <View style={styles.refunds}>
              <HomeRefunds
                refunds={refunds}
                failed={refundError}
                openingId={openingRefund}
                onOpen={onOpenRefund}
                onRetry={onRetryRefunds}
                compact
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

/** The row's arrow, which turns over as the list opens. */
function Chevron({ up }: { up: boolean }) {
  const turn = useDrawnValue('home-upcoming-chevron', up ? 1 : 0);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <Animated.View style={style}>
      <Feather name="chevron-down" size={16} color={theme.colors.link} />
    </Animated.View>
  );
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    section: { gap: 4 },
    sectionContent: { marginHorizontal: SCREEN.gutter, gap: 4 },
    more: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 12,
    },
    moreOpen: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.home.edge,
    },
    // As wide as a date tile, so the names after it start where the titles do.
    moreCount: {
      minWidth: 38,
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 10,
      backgroundColor: homeTones.spent.fill,
    },
    moreCountText: { fontFamily: theme.font.bodyBold, fontSize: 12, lineHeight: 16, color: homeInk.link },
    moreText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.link },
    retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
    retryText: { color: theme.colors.link, fontFamily: theme.font.bodyMedium, fontSize: 13 },
    card: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
    },
    listDivider: {
      marginLeft: 62,
      marginRight: 12,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.home.edge,
    },
    refunds: {
      marginTop: 4,
      marginHorizontal: -12,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.surface,
    },
    empty: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    emptyIconBadge: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: theme.colors.home.control,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyChevron: {
      opacity: theme.opacity.disabled,
    },
    copy: { flex: 1, minWidth: 0, gap: 3 },
    emptyTitle: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: theme.colors.textPrimary,
      letterSpacing: -0.1,
    },
  })
);
