import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { pushOnce } from '@/lib/pushOnce';
import { Text } from '@/components/Text';
import { Collapsible } from '@/components/Collapsible';
import { Section } from '@/components/Section';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { ROW_LAYOUT, ROW_EXIT } from '@/lib/animation';
import { SCREEN } from '@/components/screenStyles';
import { formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { dayMonth } from '@/lib/dateLabels';
import { withPressed } from '@/lib/pressed';
import type { ExpectedRefund } from '@/db/refundTracking';
import { homeInk } from '@/theme/ink';
import { buildComingUp, type ComingUpItem } from './comingUp';
import type { Upcoming } from './upcomingItems';
import { UpcomingRow } from './UpcomingRow';
import { HomeRefunds } from './HomeRefunds';
import { useToday } from '@/hooks/useToday';
import { themedStyles } from '@/theme/themedStyles';

function PaymentRow({
  entry,
  repeatDate,
  part,
}: {
  entry: ComingUpItem;
  /** Everything this loan or rule still owes this month, this row's payment included. */
  part?: DuePart;
  /** The row above is due the same day: its "Due in 10 days" is not said again. */
  repeatDate: boolean;
}) {
  const { item } = entry;
  // The oldest payment may be from an earlier month, and then the rest are not all this month's.
  const late = item.sortDate.slice(0, 7) < useToday().slice(0, 7);
  const moreMinor = part ? part.totalMinor - item.amountMinor : 0;
  const extra =
    part && part.count > 1 && moreMinor > 0
      ? `+${part.count - 1} more ${late ? 'due' : 'this month'}, ${formatMoney(roundedMinor(moreMinor), item.currency)}`
      : undefined;
  return (
    <UpcomingRow
      title={item.title}
      subtitle={repeatDate ? '' : item.subtitle}
      extra={extra}
      amountMinor={item.amountMinor}
      currency={item.currency}
      sign={item.sign}
      onPress={() =>
        item.urgent && item.ruleId
          ? pushOnce({
              pathname: '/recurring',
              params: { tab: 'upcoming', upcoming: item.sortDate, rule: item.ruleId },
            })
          : pushOnce(item.route)
      }
      urgent={item.urgent}
      soon={item.pinned && !item.urgent}
      date={item.sortDate}
      actionLabel={item.pinned && item.payable ? 'Pay' : item.urgent ? 'Review' : undefined}
      highlight={item.pinned}
      payInline
    />
  );
}

type DuePart = { count: number; totalMinor: number };

function sameDayAsPrev(list: ComingUpItem[], i: number) {
  return list[i - 1]?.item.sortDate === list[i].item.sortDate;
}

/** About the height of one payment row and its line. */
const ROW_ESTIMATE = 57;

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
  stillToPayParts,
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
  stillToPayParts?: ReadonlyMap<string, DuePart> | null;
  loadFailed?: boolean;
  onRetry?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  const items = buildComingUp({ upcoming, today });
  const [first, ...rest] = items;
  const folded = !open && rest.length > 0;
  const preview = rest
    .slice(0, 2)
    .map((entry) => entry.item.title)
    .join(', ');
  // What the header's total holds beyond the rows: payments due too far off to be listed yet.
  const laterMinor =
    stillToPayParts && first
      ? stillToPayMinor -
        roundedMinor(items.reduce((sum, entry) => sum + (stillToPayParts.get(entry.key)?.totalMinor ?? 0), 0))
      : 0;
  const showRefunds = refunds.length > 0 || refundError;
  // With one payment listed that is all of the total, the summary line would only repeat its row.
  const onlyRow = !!stillToPayParts && items.length === 1 && laterMinor === 0;
  // With nothing inside the window the empty row still says what comes next (soonest first, as `all` is sorted).
  const later = first
    ? undefined
    : (upcoming.all ?? (upcoming.next ? [upcoming.next] : [])).find(
        (item) => item.sign === '-' && item.amountMinor > 0
      );
  const laterLine = later
    ? `Next: ${later.title} · ${formatMoney(later.amountMinor, later.currency)} on ${dayMonth(later.sortDate)}`
    : undefined;
  return (
    <Section
      compact
      title="Upcoming"
      subtitle={
        stillToPayMinor > 0 && !onlyRow
          ? `${formatMoney(stillToPayMinor)} still to pay this month`
          : undefined
      }
      onSeeAll={onSeeAll}
      actionLabel="View scheduled"
    >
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
              <PaymentRow entry={first} repeatDate={false} part={stillToPayParts?.get(first.key)} />
            </Animated.View>
          ) : loadFailed ? null : (
            <Pressable
              onPress={onSeeAll}
              accessibilityRole="button"
              accessibilityLabel={['Nothing due in the next 10 days', laterLine, 'Open Scheduled']
                .filter(Boolean)
                .join('. ')}
              style={withPressed(styles.empty)}
            >
              <View style={styles.emptyIconBadge}>
                <Feather name="check-circle" size={18} color={theme.colors.incomeText} />
              </View>
              <View style={styles.copy}>
                <Text style={styles.emptyTitle}>Nothing due in the next 10 days</Text>
                {laterLine && <Text style={styles.emptyNext}>{laterLine}</Text>}
              </View>
              <Feather
                name="chevron-right"
                size={15}
                color={theme.colors.textMuted}
                style={styles.emptyChevron}
              />
            </Pressable>
          )}
          <Collapsible open={open && rest.length > 0} warm={warm} estimate={rest.length * ROW_ESTIMATE}>
            {() =>
              rest.map((entry, i) => (
                <View key={entry.key}>
                  <View style={styles.listDivider} />
                  <PaymentRow
                    entry={entry}
                    repeatDate={sameDayAsPrev(items, i + 1)}
                    part={stillToPayParts?.get(entry.key)}
                  />
                </View>
              ))
            }
          </Collapsible>
          {folded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${rest.length} more coming up. Show them`}
              accessibilityHint={preview}
              accessibilityState={{ expanded: false }}
              onPressIn={() => setWarm(true)}
              onPress={() => {
                haptics.tap();
                setOpen(true);
              }}
              style={withPressed(styles.more)}
            >
              <View style={styles.moreCount}>
                <Text style={styles.moreCountText}>{`+${rest.length}`}</Text>
              </View>
              <Text style={styles.moreText} numberOfLines={1}>
                {preview || 'More payments'}
              </Text>
              <Feather name="chevron-down" size={16} color={theme.colors.link} />
            </Pressable>
          )}
          {open && rest.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show less"
              accessibilityState={{ expanded: true }}
              onPress={() => {
                haptics.tap();
                setOpen(false);
              }}
              style={withPressed(styles.more)}
            >
              <Text style={styles.moreText}>Show less</Text>
              <Feather name="chevron-up" size={16} color={theme.colors.link} />
            </Pressable>
          )}
          {laterMinor > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${formatMoney(laterMinor)} more later this month. Open Scheduled`}
              onPress={onSeeAll}
              style={withPressed(styles.more)}
            >
              <Text style={styles.moreText}>{`${formatMoney(laterMinor)} more later this month`}</Text>
              <Feather name="chevron-right" size={16} color={theme.colors.link} />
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
              />
            </View>
          )}
        </View>
      </View>
    </Section>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sectionContent: { marginHorizontal: SCREEN.gutter, gap: 4 },
    more: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.home.edge,
    },
    moreCount: {
      paddingHorizontal: 9,
      paddingVertical: 2,
      borderRadius: 10,
      backgroundColor: homeInk.chip,
    },
    moreCountText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.link },
    moreText: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 15, color: homeInk.link },
    retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
    retryText: { color: theme.colors.link, fontFamily: theme.font.bodyMedium, fontSize: 13 },
    card: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
      ...theme.shadow.card,
    },
    listDivider: {
      // Where the bill names start: the row's inset, its mark, and the gap after it.
      marginLeft: SCREEN.rowInset + SCREEN.mark + 12,
      marginRight: SCREEN.rowInset,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.home.edge,
    },
    refunds: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.home.edge },
    empty: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingHorizontal: 16,
      paddingVertical: 8,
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
    emptyNext: {
      fontFamily: theme.font.body,
      fontSize: 12,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
  })
);
