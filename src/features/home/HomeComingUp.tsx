import { View, Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { pushOnce } from '@/lib/pushOnce';
import { Text } from '@/components/Text';
import { Section } from '@/components/Section';
import { LINK } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { ROW_LAYOUT, ROW_EXIT } from '@/lib/animation';
import { SCREEN, tile } from '@/components/screenStyles';
import { formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { plural } from '@/lib/plural';
import { dayMonth } from '@/lib/dateLabels';
import { withPressed } from '@/lib/pressed';
import type { ExpectedRefund } from '@/db/refundTracking';
import { accountIcon } from '@/lib/account';
import { HomeMark } from './HomeMark';
import { homeRow } from './homeRow';
import { buildComingUp, type ComingUpItem } from './comingUp';
import type { Upcoming } from './upcomingItems';
import { UpcomingRow } from './UpcomingRow';
import { HomeRefunds } from './HomeRefunds';
import { themedStyles } from '@/theme/themedStyles';

function PaymentRow({ entry }: { entry: ComingUpItem }) {
  const { item } = entry;
  return (
    <UpcomingRow
      title={item.title}
      subtitle={item.subtitle}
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
      payInline
      icon={item.icon ?? paymentIcon(item)}
    />
  );
}

/** An EMI is drawn as the bank it goes to and a card bill as a card. */
function paymentIcon(item: ComingUpItem['item']) {
  if (!item.payable) return undefined;
  return accountIcon(item.key.startsWith('loan-') ? 'bank' : 'credit_card');
}

type DuePart = { count: number; totalMinor: number };

/** The line under the next payment: what else is to pay this month, or else what else is listed as coming. */
export function moreLine(
  first: ComingUpItem,
  listed: number,
  stillToPayMinor: number,
  parts: ReadonlyMap<string, DuePart> | null | undefined
): { label: string; minor: number | null } | null {
  if (parts) {
    const counted = parts.has(first.key);
    const count = [...parts.values()].reduce((sum, part) => sum + part.count, 0) - (counted ? 1 : 0);
    const minor = roundedMinor(stillToPayMinor - (counted ? first.item.amountMinor : 0));
    if (count > 0 && minor > 0) return { label: plural(count, 'more payment'), minor };
  }
  return listed > 1 ? { label: `${listed - 1} more coming up`, minor: null } : null;
}

/**
 * Home's Scheduled: the most pressing payment due in the next 10 days (or overdue), with its Pay button, and one line
 * for the rest, which Scheduled lists. Pending refunds sit under it.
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
  /** Unpaid EMIs and bills left this month (0 = none). */
  stillToPayMinor?: number;
  stillToPayParts?: ReadonlyMap<string, DuePart> | null;
  loadFailed?: boolean;
  onRetry?: () => void;
}) {
  const items = buildComingUp({ upcoming, today });
  const first = items[0];
  const showRefunds = refunds.length > 0 || refundError;
  const more = first ? moreLine(first, items.length, stillToPayMinor, stillToPayParts) : null;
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
    <Section compact title="Scheduled" onSeeAll={onSeeAll} actionLabel="See all">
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
        <View style={styles.list}>
          {first ? (
            <Animated.View key={first.key} exiting={ROW_EXIT} layout={ROW_LAYOUT}>
              <PaymentRow entry={first} />
            </Animated.View>
          ) : loadFailed ? null : (
            <Pressable
              onPress={onSeeAll}
              accessibilityRole="button"
              accessibilityLabel={['Nothing due in the next 10 days', laterLine, 'Open Scheduled']
                .filter(Boolean)
                .join('. ')}
              style={withPressed(homeRow.row)}
            >
              <HomeMark name="check" tone="good" round />
              <View style={homeRow.copy}>
                <Text style={homeRow.title}>Nothing due in the next 10 days</Text>
                {laterLine && <Text style={homeRow.sub}>{laterLine}</Text>}
              </View>
              <Feather name="chevron-right" size={15} color={theme.colors.textMuted} />
            </Pressable>
          )}
          {more && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[
                more.label,
                more.minor != null && formatMoney(more.minor),
                'Open Scheduled',
              ]
                .filter(Boolean)
                .join('. ')}
              onPress={onSeeAll}
              style={withPressed(styles.more)}
            >
              <Text style={styles.moreText}>{more.label}</Text>
              <View style={styles.moreEnd}>
                {more.minor != null && <Text style={styles.moreAmount}>{formatMoney(more.minor)}</Text>}
                <Feather name="chevron-right" size={16} color={theme.colors.textSecondary} />
              </View>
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
    sectionContent: { marginHorizontal: SCREEN.gutter },
    list: { ...tile(), borderRadius: theme.radius.xl2 },
    more: {
      minHeight: 44,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    moreText: { ...homeRow.sub, fontFamily: theme.font.body, fontSize: 13 },
    moreEnd: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
    moreAmount: { ...homeRow.amount, fontFamily: theme.font.bodyMedium, maxWidth: '100%', fontSize: 13 },
    retry: { minHeight: 48, justifyContent: 'center' },
    retryText: LINK,
    refunds: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
  })
);
